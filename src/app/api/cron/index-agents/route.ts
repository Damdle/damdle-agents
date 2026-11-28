import { type NextRequest, NextResponse } from "next/server";
import { indexAndRemember } from "@/lib/agents/indexer-run";
import { refreshTools } from "@/lib/agents/tool-registry-run";
import { isCronAuthorised } from "@/lib/cron-auth";
import { createAdminClient } from "@/lib/supabase/admin";

// Daily refresh of discovered agents, triggered by Vercel Cron (see vercel.json). A listing whose source has gone,
// opted out or been disallowed is removed; one that keeps failing is dropped from the refresh list.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const BATCH = 25;
const MAX_FAILURES = 5;

export async function GET(request: NextRequest) {
  if (!isCronAuthorised(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ skipped: "not configured" });

  const { data: seeds } = await admin
    .from("agent_index_seeds")
    .select("url, fail_count")
    .lt("fail_count", MAX_FAILURES)
    .order("last_checked_at", { ascending: true, nullsFirst: true })
    .limit(BATCH)
    .returns<{ url: string; fail_count: number }[]>();

  const counts = { indexed: 0, gone: 0, skipped: 0, failed: 0 };
  for (const seed of seeds ?? []) {
    const outcome = await indexAndRemember(seed.url);
    counts[outcome.status] += 1;
    if (outcome.status === "failed" || outcome.status === "skipped") {
      await admin
        .from("agent_index_seeds")
        .update({ last_checked_at: new Date().toISOString(), last_status: outcome.status, fail_count: seed.fail_count + 1 })
        .eq("url", seed.url);
    }
  }
  const toolSources = await refreshTools();
  return NextResponse.json({ checked: (seeds ?? []).length, ...counts, toolSources });
}
