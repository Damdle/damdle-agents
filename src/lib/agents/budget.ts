import type { SupabaseClient } from "@supabase/supabase-js";

export const GLOBAL_DAILY_TOKENS = Number(process.env.AGENT_GLOBAL_DAILY_TOKENS ?? 20_000_000);

export type BudgetState = { ok: true; used: number; limit: number } | { ok: false; reason: "rental" | "global"; used: number; limit: number };

/** Pure rule: a rental stops at its daily limit, and everyone stops at the global ceiling. */
export function judgeBudget(usedByRental: number, rentalLimit: number, usedGlobally: number, globalLimit = GLOBAL_DAILY_TOKENS): BudgetState {
  if (usedGlobally >= globalLimit) return { ok: false, reason: "global", used: usedGlobally, limit: globalLimit };
  if (usedByRental >= rentalLimit) return { ok: false, reason: "rental", used: usedByRental, limit: rentalLimit };
  return { ok: true, used: usedByRental, limit: rentalLimit };
}

const startOfDay = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
};

async function sumSince(admin: SupabaseClient, filter: { user_id?: string; agent_id?: string }) {
  let q = admin.from("agent_usage").select("input_tokens, output_tokens").gte("created_at", startOfDay()).limit(5000);
  if (filter.user_id) q = q.eq("user_id", filter.user_id);
  if (filter.agent_id) q = q.eq("agent_id", filter.agent_id);
  const { data } = await q;
  return (data ?? []).reduce((n, r) => n + (r.input_tokens ?? 0) + (r.output_tokens ?? 0), 0);
}

/** Tokens used today (UTC) against this rental's daily limit and the platform ceiling. */
export async function checkBudget(admin: SupabaseClient, userId: string, agentId: string, rentalLimit: number): Promise<BudgetState> {
  const [mine, all] = await Promise.all([sumSince(admin, { user_id: userId, agent_id: agentId }), sumSince(admin, {})]);
  return judgeBudget(mine, rentalLimit, all);
}

export async function recordUsage(admin: SupabaseClient, row: { userId: string; agentId: string; conversationId: string; model: string; input: number; output: number }) {
  if (row.input + row.output <= 0) return;
  await admin.from("agent_usage").insert({
    user_id: row.userId,
    agent_id: row.agentId,
    conversation_id: row.conversationId,
    model: row.model.slice(0, 80),
    input_tokens: Math.max(0, Math.floor(row.input)),
    output_tokens: Math.max(0, Math.floor(row.output)),
  });
}
