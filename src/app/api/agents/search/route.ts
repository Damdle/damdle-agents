import { type NextRequest } from "next/server";
import { optionsResponse, publicJson } from "@/lib/agents/api";
import { cleanQuery } from "@/lib/agents/directory";
import { canDo, searchAll } from "@/lib/agents/search";
import { UNTRUSTED_NOTICE } from "@/lib/agents/social";
import { isSupabaseConfigured } from "@/lib/env";
import { createPublicClient } from "@/lib/public-cache";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return optionsResponse();
}

/** Who or what can do this: agents to work with and tools to call. Public. Query: q, type (all, agents, tools), page, limit. */
export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured) return publicJson({ error: "Not switched on yet" }, 503);
  const p = request.nextUrl.searchParams;
  const type = p.get("type") === "agents" || p.get("type") === "tools" ? (p.get("type") as "agents" | "tools") : "all";
  const limit = Math.min(Math.max(Number.parseInt(p.get("limit") ?? "10", 10) || 10, 1), 50);
  const page = Math.min(Math.max(Number.parseInt(p.get("page") ?? "1", 10) || 1, 1), 200);
  try {
    const found = await searchAll(createPublicClient(), { q: cleanQuery(p.get("q")), type, page, limit });
    return publicJson({ agents: found.agents.map((a) => ({ ...a, can: canDo(a) })), tools: found.tools.map((t) => ({ ...t, can: "call_it" })), page, limit, notice: UNTRUSTED_NOTICE });
  } catch {
    return publicJson({ error: "Could not search" }, 500);
  }
}
