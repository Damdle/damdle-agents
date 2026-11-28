import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AGENT_COLUMNS, type Agent } from "./types";
import { DEFAULT_POLICY, normalizePolicy, type Policy } from "./autonomy";
import type { PersonalContext, PersonalNote } from "./personal";

export type PersonalAgentRecord = {
  agent_id: string;
  owner_id: string;
  display_name: string;
  headline: string | null;
  listed: boolean;
  agent: Agent;
};

const RECORD = `agent_id, owner_id, display_name, headline, listed, agent:agents(${AGENT_COLUMNS})`;

/** Make sure this builder has a personal agent. The database does it when the account is made; this heals the rare miss. */
export async function ensurePersonalAgent(supabase: SupabaseClient): Promise<string | null> {
  const { data, error } = await supabase.rpc("ensure_my_personal_agent");
  return error ? null : ((data as string | null) ?? null);
}

export async function getPersonalAgent(supabase: SupabaseClient, userId: string): Promise<PersonalAgentRecord | null> {
  const read = async () => {
    const { data } = await supabase.from("personal_agents").select(RECORD).eq("owner_id", userId).maybeSingle<PersonalAgentRecord>();
    return data ?? null;
  };
  const found = await read();
  if (found) return found;
  return (await ensurePersonalAgent(supabase)) ? read() : null;
}

export async function loadPolicy(supabase: SupabaseClient, userId: string): Promise<Policy> {
  const { data } = await supabase
    .from("agent_policies")
    .select("autonomy, auto_tools, max_auto_per_day, max_people_per_day, paused")
    .eq("owner_id", userId)
    .maybeSingle();
  return data ? normalizePolicy(data) : DEFAULT_POLICY;
}

export type MemoryRow = { id: string; kind: string; body: string; source: "owner" | "agent"; created_at: string };

export async function listMemories(supabase: SupabaseClient, userId: string, limit = 100): Promise<MemoryRow[]> {
  const { data } = await supabase
    .from("agent_memories")
    .select("id, kind, body, source, created_at")
    .eq("owner_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<MemoryRow[]>();
  return data ?? [];
}

/** What a personal agent needs at the start of a turn: its owner's rules, notes and name. */
export async function loadPersonalContext(supabase: SupabaseClient, userId: string): Promise<PersonalContext> {
  const [personal, policy, notes, profile] = await Promise.all([
    supabase.from("personal_agents").select("display_name").eq("owner_id", userId).maybeSingle<{ display_name: string }>(),
    loadPolicy(supabase, userId),
    listMemories(supabase, userId, 25),
    supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle<{ full_name: string | null }>(),
  ]);
  const mapped: PersonalNote[] = notes.map((n) => ({ kind: n.kind, body: n.body }));
  return { agentName: personal.data?.display_name ?? "Your agent", ownerName: profile.data?.full_name ?? null, policy, notes: mapped };
}

export type ListedAgent = { slug: string; name: string; headline: string | null; owner_id: string; owner_name: string | null; avatar: string | null };

/** Personal agents their owners chose to list. Row level security already hides everyone else's, and anyone who is not discoverable or is suspended. */
export async function listListedAgents(supabase: SupabaseClient, opts: { q?: string; limit?: number } = {}): Promise<ListedAgent[]> {
  const term = (opts.q ?? "").replace(/[,()%*_\\"'`;:]/g, " ").trim().slice(0, 60);
  let query = supabase
    .from("personal_agents")
    .select("display_name, headline, owner_id, agent:agents(slug, avatar), owner:profiles(full_name)")
    .eq("listed", true);
  if (term) query = query.or(`display_name.ilike.%${term}%,headline.ilike.%${term}%`);
  const { data } = await query
    .order("updated_at", { ascending: false })
    .limit(opts.limit ?? 24)
    .returns<{ display_name: string; headline: string | null; owner_id: string; agent: { slug: string; avatar: string | null } | null; owner: { full_name: string | null } | null }[]>();
  return (data ?? [])
    .filter((r) => r.agent)
    .map((r) => ({ slug: r.agent!.slug, name: r.display_name, headline: r.headline, owner_id: r.owner_id, owner_name: r.owner?.full_name ?? null, avatar: r.agent!.avatar }));
}

/** One listed agent for its public page, with who it works for. Null unless it is listed (or the viewer owns it). */
export async function getListedAgent(supabase: SupabaseClient, slug: string): Promise<(ListedAgent & { agent_id: string; listed: boolean }) | null> {
  const { data } = await supabase
    .from("agents")
    .select("id, slug, avatar, kind, personal:personal_agents(display_name, headline, owner_id, listed, owner:profiles(full_name))")
    .eq("slug", slug)
    .eq("kind", "personal")
    .maybeSingle<{ id: string; slug: string; avatar: string | null; kind: string; personal: { display_name: string; headline: string | null; owner_id: string; listed: boolean; owner: { full_name: string | null } | null } | null }>();
  if (!data?.personal) return null;
  const p = data.personal;
  return { agent_id: data.id, slug: data.slug, name: p.display_name, headline: p.headline, owner_id: p.owner_id, owner_name: p.owner?.full_name ?? null, avatar: data.avatar, listed: p.listed };
}
