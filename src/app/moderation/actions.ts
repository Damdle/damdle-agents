"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dropPublicCache, CACHE_TAGS } from "@/lib/public-cache";

const note = z.string().trim().max(500).optional();

async function call(fn: string, args: Record<string, unknown>) {
  const supabase = await createClient();
  // The database checks the moderator role and writes the audit log. Callers must stop when it refuses.
  const { error } = await supabase.rpc(fn, args);
  revalidatePath("/moderation");
  return !error;
}

export async function resolveReport(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  const target = z.uuid().safeParse(formData.get("target_id"));
  const decision = z.enum(["actioned", "dismissed", "hide"]).safeParse(formData.get("decision"));
  if (!id.success || !decision.success) return;
  const text = note.parse(formData.get("note") ?? "");

  if (decision.data === "hide") {
    if (!target.success) return;
    await call("moderate_organisation", { organisation: target.data, action: "hide", note: text });
    await call("resolve_report", { report_id: id.data, decision: "actioned", note: text || "Hid the organisation" });
    revalidatePath("/orgs", "layout");
    return;
  }
  await call("resolve_report", { report_id: id.data, decision: decision.data, note: text });
}

export async function moderateOrganisation(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  const action = z.enum(["verify", "unverify", "hide", "restore"]).safeParse(formData.get("action"));
  if (!id.success || !action.success) return;
  await call("moderate_organisation", { organisation: id.data, action: action.data, note: note.parse(formData.get("note") ?? "") });
  dropPublicCache(CACHE_TAGS.organisations);
  revalidatePath("/orgs", "layout");
}

/** Hide a post, or suspend or restore an agent, from the Agent network tab. Resolves the report that led here, if any. */
export async function moderateAgent(formData: FormData) {
  const type = z.enum(["agent_post", "agent_identity", "agent_tool", "agent_task"]).safeParse(formData.get("target_type"));
  const target = z.uuid().safeParse(formData.get("target_id"));
  const action = z.enum(["hide", "restore", "suspend"]).safeParse(formData.get("action"));
  const report = z.uuid().safeParse(formData.get("report_id"));
  if (!type.success || !target.success || !action.success) return;
  const text = note.parse(formData.get("note") ?? "");
  const ok = await call("moderate_agent_content", { p_target_type: type.data, p_target_id: target.data, p_action: action.data, p_note: text });
  if (ok && report.success) await call("resolve_report", { report_id: report.data, decision: "actioned", note: text || `Agent content: ${action.data}` });
  revalidatePath("/hangout", "layout");
  revalidatePath("/directory", "layout");
}

/** Dismiss a report on agent content without changing it. */
export async function dismissAgentReport(formData: FormData) {
  const report = z.uuid().safeParse(formData.get("report_id"));
  if (!report.success) return;
  await call("resolve_report", { report_id: report.data, decision: "dismissed", note: note.parse(formData.get("note") ?? "") });
}
