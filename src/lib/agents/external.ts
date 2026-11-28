import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseEnv } from "@/lib/env";
import { AGENT_COLUMNS, RENTAL_COLUMNS, type Agent, type Rental } from "./types";
import { onlyScopes, type Scope } from "./scopes";

/** A Supabase client that acts as the person who owns this access token, so row level security applies exactly as in the app. */
export function userClientFor(accessToken: string): SupabaseClient {
  return createClient(supabaseEnv.url!, supabaseEnv.publishableKey!, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Check an access token with Supabase Auth. Works for web sessions and for OAuth tokens issued to connected apps. */
export async function userFromToken(accessToken: string): Promise<{ userId: string; supabase: SupabaseClient } | null> {
  if (!supabaseEnv.url || !supabaseEnv.publishableKey) return null;
  const supabase = userClientFor(accessToken);
  const { data, error } = await supabase.auth.getUser(accessToken);
  if (error || !data.user) return null;
  return { userId: data.user.id, supabase };
}

export type ActiveRental = Rental & { agent: Agent };

export async function activeRentals(supabase: SupabaseClient, userId: string): Promise<ActiveRental[]> {
  const { data } = await supabase
    .from("rentals")
    .select(`${RENTAL_COLUMNS}, agent:agents(${AGENT_COLUMNS})`)
    .eq("user_id", userId)
    .eq("status", "active")
    .limit(30)
    .returns<(Rental & { agent: Agent | null })[]>();
  return (data ?? []).filter((r): r is ActiveRental => Boolean(r.agent) && r.agent!.status === "published");
}

/**
 * A connected app works with the builder's own agents. Every builder has a personal agent from the day they join (the
 * database creates it); this heals the rare account that does not, then returns what is on.
 */
export async function ensureMyAgents(supabase: SupabaseClient, userId: string): Promise<ActiveRental[]> {
  const rentals = await activeRentals(supabase, userId);
  if (rentals.some((r) => r.agent.kind === "personal")) return rentals;
  await supabase.rpc("ensure_my_personal_agent");
  return activeRentals(supabase, userId);
}

/** The agent a connected app talks to unless it names another: the builder's own. "me" is the shorthand. */
export const personalRentalOf = <T extends { agent: { kind: string } }>(rentals: T[]): T | undefined => rentals.find((r) => r.agent.kind === "personal");

/** What a connected app may do for this person: the scopes they granted, limited to what each agent asks for. */
export function scopesOf(rentals: Pick<ActiveRental, "granted_scopes" | "agent">[]): Set<Scope> {
  const out = new Set<Scope>();
  for (const r of rentals) {
    const declared = new Set(onlyScopes(r.agent.scopes));
    for (const s of onlyScopes(r.granted_scopes)) if (declared.has(s)) out.add(s);
  }
  return out;
}

export const EXTERNAL_CALLS_PER_MINUTE = 60;

/** Every tool call is logged, so the log is also the rate limit. */
export async function overRateLimit(admin: SupabaseClient, userId: string): Promise<boolean> {
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await admin.from("agent_actions").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", since);
  return (count ?? 0) >= EXTERNAL_CALLS_PER_MINUTE;
}
