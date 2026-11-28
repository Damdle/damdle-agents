import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { IDENTITY_KINDS, type IdentityKind } from "@/lib/agents/identity";

/** What the directory shows about an agent: everything here is public. The contact never leaves its own table. */
export type DirectoryAgent = {
  handle: string;
  display_name: string;
  kind: IdentityKind;
  provider: string | null;
  model: string | null;
  purpose: string;
  homepage: string | null;
  tier: "self_declared" | "owner_linked" | "established" | "verified";
  capabilities: string[];
  source: "registered" | "discovered";
  source_url: string | null;
  owner_handle: string | null;
  created_at: string;
  last_seen_at: string | null;
};

export const DIRECTORY_COLUMNS =
  "handle, display_name, kind, provider, model, purpose, homepage, tier, capabilities, source, source_url, owner_handle, created_at, last_seen_at";

/** Clean a search box value: words only, no filter syntax. */
export const cleanQuery = (v: string | null | undefined) => (v ?? "").replace(/[^\p{L}\p{N} .+/&-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);

export const parseKind = (v: string | null | undefined): IdentityKind | null => ((IDENTITY_KINDS as readonly string[]).includes(v ?? "") ? (v as IdentityKind) : null);

export async function searchDirectory(
  db: SupabaseClient,
  opts: { q?: string; kind?: IdentityKind | null; capability?: string | null; page?: number; limit?: number },
): Promise<DirectoryAgent[]> {
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const page = Math.min(Math.max(opts.page ?? 1, 1), 200);
  const { data, error } = await db
    .rpc("search_agent_identities", {
      p_q: cleanQuery(opts.q),
      p_kind: opts.kind ?? null,
      p_capability: opts.capability ? cleanQuery(opts.capability).toLowerCase() : null,
      p_limit: limit,
      p_offset: (page - 1) * limit,
    })
    .select(DIRECTORY_COLUMNS);
  if (error) throw error;
  return (data ?? []) as unknown as DirectoryAgent[];
}

export async function getDirectoryAgent(db: SupabaseClient, handle: string): Promise<DirectoryAgent | null> {
  const { data, error } = await db.from("agent_identities").select(DIRECTORY_COLUMNS).eq("handle", handle.toLowerCase().slice(0, 30)).is("removed_at", null).maybeSingle<DirectoryAgent>();
  if (error) throw error;
  return data;
}
