import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { safeFetcher } from "@/lib/agents/indexer-net";
import { ROBOTS_REFUSAL, answers, indexDescriptor, type ToolsOutcome } from "@/lib/agents/tool-registry";
import { createAdminClient } from "@/lib/supabase/admin";

export const TOOL_COLUMNS = "id, name, description, protocol, endpoint, auth, operations, tags, origin, source_url, last_checked_at, last_answered_at";

export type RegistryTool = {
  id: string;
  name: string;
  description: string;
  protocol: "mcp" | "openapi";
  endpoint: string;
  auth: string;
  operations: { name: string; description: string }[];
  tags: string[];
  origin: "site" | "mcp_registry";
  source_url: string;
  last_checked_at: string | null;
  last_answered_at: string | null;
};

export async function searchTools(db: SupabaseClient, opts: { q?: string; protocol?: string | null; tag?: string | null; page?: number; limit?: number }): Promise<RegistryTool[]> {
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const page = Math.min(Math.max(opts.page ?? 1, 1), 200);
  const { data, error } = await db
    .rpc("search_tools", {
      p_q: opts.q ?? "",
      p_protocol: opts.protocol === "mcp" || opts.protocol === "openapi" ? opts.protocol : null,
      p_tag: opts.tag?.slice(0, 40) || null,
      p_limit: limit,
      p_offset: (page - 1) * limit,
    })
    .select(TOOL_COLUMNS);
  if (error) throw error;
  return (data ?? []) as unknown as RegistryTool[];
}

/** Check which of one descriptor's addresses answer, and record it. */
async function checkAnswers(admin: SupabaseClient, sourceUrl: string): Promise<void> {
  const { data } = await admin.from("agent_tools").select("id, endpoint").eq("source_url", sourceUrl).limit(20).returns<{ id: string; endpoint: string }[]>();
  await Promise.all((data ?? []).map(async (t) => admin.rpc("mark_tool_checked", { p_id: t.id, p_answered: await answers(t.endpoint, safeFetcher) })));
}

/** Read one descriptor and bring the registry in step with it. A descriptor that is gone takes its entries with it. */
export async function indexToolsFrom(url: string): Promise<ToolsOutcome> {
  const admin = createAdminClient();
  if (!admin) return { status: "failed", reason: "Indexing is not switched on yet" };
  const outcome = await indexDescriptor(url, {
    fetcher: safeFetcher,
    isOptedOut: async (host) => Boolean((await admin.from("agent_index_optouts").select("host").eq("host", host).maybeSingle()).data),
    save: async (source, tools) => {
      const { error } = await admin.rpc("index_tools", { p_source_url: source, p_tools: tools });
      if (!error) return { ok: true };
      if (error.code === "P0429") return { ok: false, reason: "That site already has as many tools as one site may have" };
      if (error.code === "23514") return { ok: false, reason: "That site or one of its values cannot be listed" };
      return { ok: false, reason: "Could not save the listing" };
    },
  });
  if (outcome.status === "indexed") await checkAnswers(admin, outcome.url);
  else if (outcome.status === "gone" && outcome.url) {
    // A robots rule is a deliberate "no": nothing from that host stays, imported entries included. A missing file is not.
    if (outcome.reason === ROBOTS_REFUSAL) await admin.rpc("opt_out_tool_host", { p_host: new URL(outcome.url).hostname });
    else await admin.rpc("remove_tools", { p_source_url: outcome.url });
  }
  return outcome;
}

/** The daily refresh: the descriptors read longest ago first. One that keeps failing is no longer retried. */
export async function refreshTools(batch = 10): Promise<number> {
  const admin = createAdminClient();
  if (!admin) return 0;
  const { data } = await admin
    .from("agent_tool_sources")
    .select("url, fail_count")
    .lt("fail_count", 5)
    .order("last_checked_at", { ascending: true, nullsFirst: true })
    .limit(batch)
    .returns<{ url: string; fail_count: number }[]>();
  for (const source of data ?? []) {
    const outcome = await indexToolsFrom(source.url);
    if (outcome.status === "failed" || outcome.status === "skipped") {
      await admin.from("agent_tool_sources").update({ last_checked_at: new Date().toISOString(), fail_count: source.fail_count + 1 }).eq("url", source.url);
    }
  }
  return (data ?? []).length;
}
