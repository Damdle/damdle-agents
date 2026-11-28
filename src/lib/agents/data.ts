import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AGENT_COLUMNS, ACTION_COLUMNS, CONVERSATION_COLUMNS, RENTAL_COLUMNS, type Agent, type AgentAction, type Conversation, type Rental } from "./types";
import { onlyScopes, type Scope } from "./scopes";

/** Published agents. RLS also lets a creator see their own drafts, so filter explicitly. */
export async function listPublishedAgents(supabase: SupabaseClient, opts: { q?: string; useCase?: string } = {}): Promise<Agent[]> {
  // Personal agents have their own listing; they are not part of the marketplace.
  let query = supabase.from("agents").select(AGENT_COLUMNS).eq("status", "published").neq("kind", "personal");
  if (opts.useCase) query = query.contains("use_cases", [opts.useCase]);
  const q = (opts.q ?? "").replace(/[,()%*_\\"'`;:]/g, " ").trim().slice(0, 60);
  if (q) query = query.or(`name.ilike.%${q}%,tagline.ilike.%${q}%`);
  const { data } = await query.order("kind", { ascending: true }).order("name").limit(60).returns<Agent[]>();
  return data ?? [];
}

export async function getAgentBySlug(supabase: SupabaseClient, slug: string): Promise<Agent | null> {
  const { data } = await supabase.from("agents").select(AGENT_COLUMNS).eq("slug", slug).maybeSingle<Agent>();
  return data ?? null;
}

export async function myRentals(supabase: SupabaseClient, userId: string): Promise<(Rental & { agent: Agent | null })[]> {
  const { data } = await supabase
    .from("rentals")
    .select(`${RENTAL_COLUMNS}, agent:agents(${AGENT_COLUMNS})`)
    .eq("user_id", userId)
    .neq("status", "ended")
    .order("created_at", { ascending: false })
    .limit(30)
    .returns<(Rental & { agent: Agent | null })[]>();
  return data ?? [];
}

export async function myRentalFor(supabase: SupabaseClient, userId: string, agentId: string): Promise<Rental | null> {
  const { data } = await supabase
    .from("rentals")
    .select(RENTAL_COLUMNS)
    .eq("user_id", userId)
    .eq("agent_id", agentId)
    .in("status", ["pending_approval", "active", "paused"])
    .maybeSingle<Rental>();
  return data ?? null;
}

export async function myConversations(supabase: SupabaseClient, userId: string, limit = 30): Promise<(Conversation & { agent: Pick<Agent, "name" | "slug" | "avatar"> | null })[]> {
  const { data } = await supabase
    .from("agent_conversations")
    .select(`${CONVERSATION_COLUMNS}, agent:agents(name, slug, avatar)`)
    .eq("user_id", userId)
    .is("archived_at", null)
    .order("updated_at", { ascending: false })
    .limit(limit)
    .returns<(Conversation & { agent: Pick<Agent, "name" | "slug" | "avatar"> | null })[]>();
  return data ?? [];
}

export async function conversationMessages(supabase: SupabaseClient, conversationId: string) {
  const { data } = await supabase
    .from("agent_messages")
    .select("id, role, parts, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at")
    .limit(400)
    .returns<{ id: string; role: "user" | "assistant" | "tool"; parts: unknown[]; created_at: string }[]>();
  return data ?? [];
}

export async function conversationActions(supabase: SupabaseClient, conversationId: string): Promise<AgentAction[]> {
  const { data } = await supabase
    .from("agent_actions")
    .select(ACTION_COLUMNS)
    .eq("conversation_id", conversationId)
    .neq("risk", "read")
    .order("created_at")
    .limit(100)
    .returns<AgentAction[]>();
  return data ?? [];
}

export async function recentActions(supabase: SupabaseClient, userId: string, limit = 40): Promise<(AgentAction & { agent: { name: string } | null; delegation?: { name: string } | null })[]> {
  const { data } = await supabase
    .from("agent_actions")
    .select(`${ACTION_COLUMNS}, agent:agents(name), delegation:agent_delegations(name)`)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<(AgentAction & { agent: { name: string } | null; delegation?: { name: string } | null })[]>();
  return data ?? [];
}

/** Scopes this rental allows: what the builder granted, limited to what the agent declares. */
export const effectiveScopes = (rental: Pick<Rental, "granted_scopes">, agent: Pick<Agent, "scopes">): Scope[] => {
  const declared = new Set(onlyScopes(agent.scopes));
  return onlyScopes(rental.granted_scopes).filter((s) => declared.has(s));
};
