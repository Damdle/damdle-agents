import "server-only";
import { indexCard, type IndexOutcome } from "@/lib/agents/indexer";
import { safeFetcher } from "@/lib/agents/indexer-net";
import { createAdminClient } from "@/lib/supabase/admin";

/** The real dependencies: the safe fetcher and the database, through the secret-key client. */
export function liveDeps() {
  const admin = createAdminClient();
  if (!admin) return null;
  return {
    admin,
    deps: {
      fetcher: safeFetcher,
      isOptedOut: async (host: string) => {
        const { data } = await admin.from("agent_index_optouts").select("host").eq("host", host).maybeSingle();
        return Boolean(data);
      },
      save: async (l: Parameters<Parameters<typeof indexCard>[1]["save"]>[0]) => {
        const { error } = await admin.rpc("index_discovered_agent", {
          p_handle: l.handle,
          p_display_name: l.display_name,
          p_kind: l.kind,
          p_provider: l.provider,
          p_purpose: l.purpose,
          p_homepage: l.homepage,
          p_capabilities: l.capabilities,
          p_source_url: l.source_url,
        });
        if (!error) return { ok: true as const };
        if (error.code === "P0429") return { ok: false as const, reason: "That site already has as many listings as one site may have" };
        if (error.code === "23514") return { ok: false as const, reason: "That name or site cannot be listed" };
        if (error.code === "23505") return { ok: false as const, reason: "That listing already exists under another address" };
        return { ok: false as const, reason: "Could not save the listing" };
      },
    },
  };
}

/** Check one address and remember it for refreshes. A listing whose source has gone is removed. */
export async function indexAndRemember(url: string): Promise<IndexOutcome | { status: "failed"; reason: string }> {
  const live = liveDeps();
  if (!live) return { status: "failed", reason: "Indexing is not switched on yet" };
  const outcome = await indexCard(url, live.deps);
  if (outcome.status === "indexed") {
    await live.admin.from("agent_index_seeds").upsert({ url: outcome.listing.source_url, last_checked_at: new Date().toISOString(), last_status: "indexed", fail_count: 0 }, { onConflict: "url" });
  } else if (outcome.status === "gone") {
    const { normaliseCardUrl } = await import("@/lib/agents/indexer");
    const n = normaliseCardUrl(url);
    if (n.ok) {
      await live.admin.rpc("remove_discovered_agent", { p_source_url: n.url });
      await live.admin.from("agent_index_seeds").delete().eq("url", n.url);
    }
  }
  return outcome;
}
