import "server-only";
import { REGISTRY_URL, readEntry, type RegistryEntry } from "@/lib/agents/mcp-registry";
import { createAdminClient } from "@/lib/supabase/admin";

const SOURCE = "mcp_registry";
const MAX_PAGE_BYTES = 3_000_000;

type Page = { servers?: RegistryEntry[]; metadata?: { nextCursor?: string } };

/** One page from the registry. The address is fixed: nothing a caller sends reaches it. */
async function fetchPage(cursor: string | null, since: string | null): Promise<Page> {
  const url = new URL(REGISTRY_URL);
  url.searchParams.set("limit", "100");
  url.searchParams.set("version", "latest");
  if (cursor) url.searchParams.set("cursor", cursor);
  if (since) url.searchParams.set("updated_since", since);
  const res = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Registry answered ${res.status}`);
  const text = await res.text();
  if (text.length > MAX_PAGE_BYTES) throw new Error("Registry page too large");
  return JSON.parse(text) as Page;
}

/**
 * Import for as long as `budgetMs` allows, remembering where it got to. The first pass reads everything; later passes
 * read only what changed since the one before. `more` says whether this pass still has pages to read.
 */
export async function importRegistry(budgetMs: number): Promise<{ pages: number; listed: number; more: boolean; error?: string }> {
  const admin = createAdminClient();
  if (!admin) return { pages: 0, listed: 0, more: false, error: "not configured" };
  const started = Date.now();
  const { data: state } = await admin.from("agent_import_state").select("cursor, since, run_started").eq("source", SOURCE).maybeSingle<{ cursor: string | null; since: string | null; run_started: string | null }>();
  let cursor = state?.cursor ?? null;
  const since = state?.since ?? null;
  const runStarted = cursor && state?.run_started ? state.run_started : new Date().toISOString();
  let pages = 0;
  let listed = 0;
  try {
    while (Date.now() - started < budgetMs) {
      const page = await fetchPage(cursor, since);
      const read = (page.servers ?? []).map(readEntry);
      const tools = read.flatMap((r) => (r.action === "list" ? [r.tool] : []));
      const removed = read.flatMap((r) => (r.action === "remove" ? [r.name] : []));
      const { data, error } = await admin.rpc("import_registry_tools", { p_tools: tools, p_removed: removed });
      if (error) throw new Error(`Could not save: ${error.code}`);
      listed += (data as number) ?? 0;
      pages += 1;
      cursor = page.metadata?.nextCursor ?? null;
      await admin.from("agent_import_state").upsert({ source: SOURCE, cursor, since: cursor ? since : runStarted, run_started: runStarted, updated_at: new Date().toISOString() });
      if (!cursor) return { pages, listed, more: false };
    }
    return { pages, listed, more: true };
  } catch (e) {
    return { pages, listed, more: Boolean(cursor), error: e instanceof Error ? e.message : "failed" };
  }
}
