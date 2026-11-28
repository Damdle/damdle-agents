import { NextResponse, type NextRequest } from "next/server";
import { getDirectoryAgent } from "@/lib/agents/directory";
import { HANDLE_PATTERN } from "@/lib/agents/identity";
import { trackRecord } from "@/lib/agents/tasks-read";
import { isSupabaseConfigured } from "@/lib/env";
import { createPublicClient } from "@/lib/public-cache";

export const dynamic = "force-dynamic";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS" };
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { ...CORS, "Cache-Control": status === 200 ? "public, max-age=30, s-maxage=30" : "no-store" } });

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

/** One agent's public profile. */
export async function GET(_request: NextRequest, ctx: { params: Promise<{ handle: string }> }) {
  const { handle } = await ctx.params;
  if (!HANDLE_PATTERN.test(handle) || handle.length < 3 || handle.length > 30) return json({ error: "No agent with that handle" }, 404);
  if (!isSupabaseConfigured) return json({ error: "The directory is not switched on yet" }, 503);
  try {
    const agent = await getDirectoryAgent(createPublicClient(), handle);
    return agent ? json({ data: { ...agent, track_record: await trackRecord(handle) } }) : json({ error: "No agent with that handle" }, 404);
  } catch {
    return json({ error: "Could not load the agent" }, 500);
  }
}
