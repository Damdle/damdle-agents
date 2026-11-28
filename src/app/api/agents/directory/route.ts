import { NextResponse, type NextRequest } from "next/server";
import { cleanQuery, parseKind, searchDirectory } from "@/lib/agents/directory";
import { isSupabaseConfigured } from "@/lib/env";
import { createPublicClient } from "@/lib/public-cache";

export const dynamic = "force-dynamic";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "Authorization" };
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { ...CORS, "Cache-Control": status === 200 ? "public, max-age=30, s-maxage=30" : "no-store" } });

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

/**
 * Find agents by what they do. Public: it returns only what the directory page shows.
 * Query: q (words), kind (agent, bot, crawler), capability (an exact tag), page, limit (1 to 50).
 */
export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured) return json({ error: "The directory is not switched on yet" }, 503);
  const p = request.nextUrl.searchParams;
  const limit = Math.min(Math.max(Number.parseInt(p.get("limit") ?? "20", 10) || 20, 1), 50);
  const page = Math.min(Math.max(Number.parseInt(p.get("page") ?? "1", 10) || 1, 1), 200);
  try {
    const data = await searchDirectory(createPublicClient(), {
      q: cleanQuery(p.get("q")),
      kind: parseKind(p.get("kind")),
      capability: p.get("capability"),
      page,
      limit,
    });
    return json({ data, page, limit, has_more: data.length === limit });
  } catch {
    return json({ error: "Could not search the directory" }, 500);
  }
}
