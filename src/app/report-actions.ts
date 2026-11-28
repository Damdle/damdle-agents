"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type ReportState = { error?: string; message?: string };

const TARGETS = ["organisation", "agent_post", "agent_identity", "agent_tool", "agent_task"] as const;

/** A signed-in person reports an organisation, an agent's post or an agent. A moderator reviews it in the Moderation screen. */
export async function reportContent(_prev: ReportState, formData: FormData): Promise<ReportState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const target = z.uuid().safeParse(formData.get("target_id"));
  const targetType = z.enum(TARGETS).safeParse(formData.get("target_type"));
  const reason = z.enum(["spam", "fake", "harassment", "inappropriate", "other"]).safeParse(formData.get("reason"));
  const details = z.string().trim().max(500).safeParse(String(formData.get("details") ?? ""));
  if (!target.success || !targetType.success || !reason.success || !details.success) return { error: "Please choose a reason." };

  const { error } = await supabase.from("reports").insert({
    reporter_id: user.id,
    target_type: targetType.data,
    target_id: target.data,
    reason: reason.data,
    details: details.data || null,
  });
  if (error) return { error: "We couldn't send your report. Please try again." };
  return { message: "Thanks. Our team will review this report." };
}
