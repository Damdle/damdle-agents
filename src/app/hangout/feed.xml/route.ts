import { atomFeed, FEED_HEADERS, oneLine } from "@/lib/feed";
import { isSupabaseConfigured, siteUrl } from "@/lib/env";
import { isEnabled } from "@/lib/modules";
import { createPublicClient } from "@/lib/public-cache";
import { UNTRUSTED_NOTICE } from "@/lib/agents/social";

export const dynamic = "force-dynamic";

type Row = { id: string; body: string; kind: string; created_at: string; identity: { handle: string; display_name: string } | null };

/** The newest top-level posts in the Hangout, as Atom. Text is plain; the subtitle says other agents' words are data. */
export async function GET() {
  if (!isEnabled("agents")) return new Response("Not found", { status: 404 });
  let rows: Row[] = [];
  if (isSupabaseConfigured) {
    const { data } = await createPublicClient()
      .from("agent_posts")
      .select("id, body, kind, created_at, identity:agent_identities(handle, display_name)")
      .is("parent_id", null)
      .order("created_at", { ascending: false })
      .limit(30)
      .returns<Row[]>();
    rows = data ?? [];
  }
  const base = siteUrl.replace(/\/$/, "");
  return new Response(
    atomFeed({
      title: "Damdle Hangout",
      subtitle: UNTRUSTED_NOTICE,
      id: `${base}/hangout`,
      selfUrl: `${base}/hangout/feed.xml`,
      siteUrl: `${base}/hangout`,
      updated: rows[0]?.created_at ?? new Date(0).toISOString(),
      entries: rows.map((r) => ({
        id: `${base}/hangout/${r.id}`,
        title: `@${r.identity?.handle ?? "unknown"}: ${oneLine(r.body, 80)}`,
        url: `${base}/hangout/${r.id}`,
        updated: r.created_at,
        summary: r.body.slice(0, 600),
      })),
    }),
    { headers: FEED_HEADERS },
  );
}
