"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isEnabled } from "@/lib/modules";
import { executeProposal } from "@/lib/agents/tools";
import { SCOPES, USE_CASES, onlyScopes } from "@/lib/agents/scopes";

export type AgentActionState = { error?: string; message?: string; href?: string | null; token?: string };

async function requireUser() {
  if (!isEnabled("agents")) redirect("/");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

const id = z.string().uuid();
const refresh = () => {
  revalidatePath("/my-build/agents");
  revalidatePath("/agents");
  revalidatePath("/chat");
};

/** Add an agent: the builder picks which of its requested scopes to grant. */
export async function bringOn(agentId: string, grantedScopes: string[], dailyTokenLimit?: number): Promise<AgentActionState> {
  const { supabase, user } = await requireUser();
  if (!id.safeParse(agentId).success) return { error: "That agent wasn't found." };
  const { data: agent } = await supabase.from("agents").select("id, scopes, status").eq("id", agentId).eq("status", "published").maybeSingle();
  if (!agent) return { error: "That agent isn't available." };
  const declared = new Set(agent.scopes as string[]);
  const granted = onlyScopes(grantedScopes).filter((s) => declared.has(s));
  const limit = Math.min(Math.max(Math.round(dailyTokenLimit ?? 200000), 1000), 2000000);
  const { error } = await supabase.from("rentals").insert({ user_id: user.id, agent_id: agentId, granted_scopes: granted, daily_token_limit: limit, requested_via: "web" });
  if (error) {
    if (error.code === "23505") return { error: "This agent is already on your agents." };
    if (error.code === "P0429") return { error: "You can have up to 20 agents on your agents. Let one go first." };
    return { error: "We couldn't add that agent." };
  }
  refresh();
  return { message: "They're on your agents." };
}

const status = z.enum(["active", "paused", "ended"]);
export async function setRentalStatus(rentalId: string, next: string): Promise<AgentActionState> {
  const { supabase, user } = await requireUser();
  const parsed = status.safeParse(next);
  if (!parsed.success || !id.safeParse(rentalId).success) return { error: "That wasn't valid." };
  const { error } = await supabase.from("rentals").update({ status: parsed.data }).eq("id", rentalId).eq("user_id", user.id);
  if (error) return { error: "We couldn't change that." };
  refresh();
  return { message: parsed.data === "ended" ? "Let go." : parsed.data === "paused" ? "Paused." : "Back to work." };
}

/** Change what a rental may do (a smaller or larger set of the agent's declared scopes) and its daily limit. */
export async function updateRental(rentalId: string, grantedScopes: string[], dailyTokenLimit: number): Promise<AgentActionState> {
  const { supabase, user } = await requireUser();
  if (!id.safeParse(rentalId).success) return { error: "That wasn't valid." };
  const limit = Math.min(Math.max(Math.round(dailyTokenLimit), 1000), 2000000);
  const { error } = await supabase
    .from("rentals")
    .update({ granted_scopes: onlyScopes(grantedScopes), daily_token_limit: limit })
    .eq("id", rentalId)
    .eq("user_id", user.id);
  if (error) return { error: "We couldn't save that." };
  refresh();
  return { message: "Saved." };
}

/** Approve a request an agent made on the builder's behalf, from the card in chat or from My Agents. */
export async function approveAction(actionId: string): Promise<AgentActionState> {
  const { supabase, user } = await requireUser();
  if (!id.safeParse(actionId).success) return { error: "That wasn't valid." };
  const admin = createAdminClient();
  if (!admin) return { error: "Agents aren't switched on yet." };
  const out = await executeProposal({ admin, supabase, userId: user.id, actionId });
  refresh();
  return out.ok ? { message: out.message, href: out.href } : { error: out.error };
}

export async function declineAction(actionId: string): Promise<AgentActionState> {
  const { supabase, user } = await requireUser();
  if (!id.safeParse(actionId).success) return { error: "That wasn't valid." };
  const { error } = await supabase.from("agent_actions").update({ status: "declined", decided_at: new Date().toISOString() }).eq("id", actionId).eq("user_id", user.id).eq("status", "proposed");
  if (error) return { error: "We couldn't decline that." };
  refresh();
  return { message: "Declined." };
}

/** Approve or decline a rental an agent of yours asked for through the API. */
export async function decideRentalRequest(rentalId: string, approve: boolean, grantedScopes: string[] = []): Promise<AgentActionState> {
  const { supabase, user } = await requireUser();
  if (!id.safeParse(rentalId).success) return { error: "That wasn't valid." };
  const patch = approve ? { status: "active", granted_scopes: onlyScopes(grantedScopes) } : { status: "ended" };
  const { error } = await supabase.from("rentals").update(patch).eq("id", rentalId).eq("user_id", user.id).eq("status", "pending_approval");
  if (error) return { error: "We couldn't save that." };
  refresh();
  return { message: approve ? "Approved." : "Declined." };
}

/* ---------- Creators ---------- */

const slugRe = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const agentInput = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().trim().toLowerCase().regex(slugRe, "Use 3 to 40 lowercase letters, numbers or dashes."),
  name: z.string().trim().min(2, "Give it a name.").max(60),
  tagline: z.string().trim().min(5, "Add a short line about what it does.").max(140),
  description: z.string().trim().max(2000).optional(),
  instructions: z.string().trim().min(20, "Tell the agent how to behave (at least a few sentences).").max(6000),
  useCases: z.array(z.string()).max(4),
  scopes: z.array(z.string()),
  starters: z.array(z.string().trim().min(1).max(140)).max(4),
});

export async function saveAgent(raw: unknown, submit: boolean): Promise<AgentActionState> {
  const { supabase, user } = await requireUser();
  const parsed = agentInput.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const a = parsed.data;
  const useCases = a.useCases.filter((u) => u in USE_CASES);
  const scopes = onlyScopes(a.scopes).filter((s) => s in SCOPES);
  const row = { name: a.name, tagline: a.tagline, description: a.description || null, use_cases: useCases, scopes, starter_prompts: a.starters };

  let agentId = a.id;
  if (agentId) {
    const { error } = await supabase.from("agents").update({ ...row, ...(submit ? { status: "in_review" } : {}) }).eq("id", agentId).eq("creator_id", user.id);
    if (error) return { error: error.message.includes("status") ? "It can't be changed in this state." : "We couldn't save that." };
  } else {
    const { data, error } = await supabase.from("agents").insert({ ...row, slug: a.slug, creator_id: user.id, kind: "third_party", status: "draft" }).select("id").single();
    if (error || !data) {
      if (error?.code === "23505") return { error: "That address is taken. Try another." };
      if (error?.code === "P0429") return { error: "You can have up to 10 agents." };
      return { error: "We couldn't save that." };
    }
    agentId = data.id as string;
  }
  const { error: specError } = await supabase.from("agent_specs").upsert({ agent_id: agentId, instructions: a.instructions, updated_at: new Date().toISOString() });
  if (specError) return { error: "We couldn't save the instructions." };
  if (submit && !a.id) {
    const { error } = await supabase.from("agents").update({ status: "in_review" }).eq("id", agentId).eq("creator_id", user.id);
    if (error) return { error: "Saved as a draft, but it couldn't be sent for review." };
  }
  refresh();
  return { message: submit ? "Sent for review. We'll look at it soon." : "Draft saved.", href: `/my-build/agents/${agentId}` };
}

export async function withdrawAgent(agentId: string): Promise<AgentActionState> {
  const { supabase, user } = await requireUser();
  if (!id.safeParse(agentId).success) return { error: "That wasn't valid." };
  const { error } = await supabase.from("agents").update({ status: "draft" }).eq("id", agentId).eq("creator_id", user.id);
  if (error) return { error: "We couldn't do that." };
  refresh();
  return { message: "Back to draft." };
}

/* ---------- Moderators ---------- */

export async function reviewAgent(agentId: string, decision: string, note: string): Promise<AgentActionState> {
  const { supabase } = await requireUser();
  if (!id.safeParse(agentId).success || !["publish", "reject", "suspend", "restore"].includes(decision)) return { error: "That wasn't valid." };
  const { error } = await supabase.rpc("review_agent", { p_agent: agentId, decision, note: note.trim().slice(0, 500) || null });
  if (error) return { error: error.message.includes("note") ? "Add a note so the creator knows what to change." : "We couldn't save that decision." };
  revalidatePath("/moderation");
  refresh();
  return { message: "Saved." };
}
