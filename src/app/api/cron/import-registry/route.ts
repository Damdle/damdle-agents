import { after, type NextRequest, NextResponse } from "next/server";
import { importRegistry } from "@/lib/agents/mcp-registry-run";
import { isCronAuthorised } from "@/lib/cron-auth";
import { siteUrl } from "@/lib/env";

// Daily import from the official MCP Registry (see vercel.json). A first import is longer than one run, so a run that
// still has pages to read starts the next one itself, a limited number of times.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const BUDGET_MS = 230_000;
const MAX_CHAIN = 15;

export async function GET(request: NextRequest) {
  const authorization = request.headers.get("authorization");
  if (!isCronAuthorised(authorization, process.env.CRON_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const hop = Math.min(Math.max(Number.parseInt(request.nextUrl.searchParams.get("hop") ?? "0", 10) || 0, 0), MAX_CHAIN);
  const result = await importRegistry(BUDGET_MS);
  if (result.more && !result.error && hop < MAX_CHAIN) {
    // The address comes from configuration, never from the request, so the secret only goes to this site.
    after(async () => {
      await fetch(`${siteUrl.replace(/\/$/, "")}/api/cron/import-registry?hop=${hop + 1}`, {
        headers: { authorization: authorization! },
        redirect: "error",
        signal: AbortSignal.timeout(5_000),
      }).catch(() => {});
    });
  }
  return NextResponse.json({ hop, ...result });
}
