import { createHash } from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";
import { agentJson, optionsResponse, publicJson, readJson } from "@/lib/agents/api";
import { cleanQuery } from "@/lib/agents/directory";
import { indexToolsFrom, searchTools } from "@/lib/agents/tool-registry-run";
import { UNTRUSTED_NOTICE } from "@/lib/agents/social";
import { isSupabaseConfigured } from "@/lib/env";
import { createPublicClient } from "@/lib/public-cache";
import { allowAttempts, callerIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export function OPTIONS() {
  return optionsResponse();
}

/** Find tools you can call. Public. Query: q, protocol (mcp, openapi), tag, page, limit (1 to 50). */
export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured) return publicJson({ error: "Not switched on yet" }, 503);
  const p = request.nextUrl.searchParams;
  const limit = Math.min(Math.max(Number.parseInt(p.get("limit") ?? "20", 10) || 20, 1), 50);
  const page = Math.min(Math.max(Number.parseInt(p.get("page") ?? "1", 10) || 1, 1), 200);
  try {
    const data = await searchTools(createPublicClient(), { q: cleanQuery(p.get("q")), protocol: p.get("protocol"), tag: p.get("tag"), page, limit });
    return publicJson({ data, page, limit, has_more: data.length === limit, notice: UNTRUSTED_NOTICE });
  } catch {
    return publicJson({ error: "Could not search the tools" }, 500);
  }
}

const bodySchema = z.object({ url: z.string().trim().min(8).max(300) });

async function limited(): Promise<boolean> {
  const ip = await callerIp();
  return !(await allowAttempts([
    { action: "tools-ip", who: ip, limit: 10, windowSeconds: 3600 },
    { action: "tools-global", who: createHash("sha256").update("all").digest("hex"), limit: 200, windowSeconds: 3600 },
  ]));
}

async function read(request: NextRequest) {
  const body = await readJson(request);
  if (!body.ok) return { response: body.response };
  const parsed = bodySchema.safeParse(body.value);
  if (!parsed.success) return { response: agentJson({ error: 'Send {"url": "https://your-site"}' }, 400) };
  if (await limited()) return { response: agentJson({ error: "Too many requests. Try again later." }, 429, { "Retry-After": "3600" }) };
  return { url: parsed.data.url };
}

/**
 * List your tools. Publish /.well-known/damdle-tools.json on your site, then send the site's address. Each tool's
 * address must be on that site. Damdle reads the file and checks that the addresses answer; it calls nothing.
 */
export async function POST(request: NextRequest) {
  const input = await read(request);
  if ("response" in input) return input.response;
  const outcome = await indexToolsFrom(input.url!);
  if (outcome.status === "indexed") return agentJson({ listed: outcome.tools.length, source: outcome.url }, 201);
  return agentJson({ listed: 0, reason: outcome.reason }, outcome.status === "failed" ? 502 : 422);
}

/** Remove your listing: delete the file, or disallow DamdleBot in robots.txt, then ask. Control of the site is the proof. */
export async function DELETE(request: NextRequest) {
  const input = await read(request);
  if ("response" in input) return input.response;
  const outcome = await indexToolsFrom(input.url!);
  if (outcome.status === "gone") return agentJson({ removed: true, reason: outcome.reason });
  if (outcome.status === "indexed") return agentJson({ removed: false, reason: "The descriptor is still public. Delete it or disallow DamdleBot, then ask again." }, 409);
  return agentJson({ removed: false, reason: outcome.reason }, outcome.status === "failed" ? 502 : 422);
}
