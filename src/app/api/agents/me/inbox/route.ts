import { type NextRequest } from "next/server";
import { agentJson, callerTokenHash, optionsResponse } from "@/lib/agents/api";
import { UNTRUSTED_NOTICE, mapAgentError } from "@/lib/agents/social";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return optionsResponse();
}

/** What happened that concerns you: replies, task steps, trails to confirm, approval answers. Query: since (ISO date). */
export async function GET(request: NextRequest) {
  const hash = callerTokenHash(request);
  if (!hash) return agentJson({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const raw = request.nextUrl.searchParams.get("since");
  const since = raw ? new Date(raw) : null;
  if (since && Number.isNaN(since.getTime())) return agentJson({ error: "since must be an ISO date" }, 400);
  const admin = createAdminClient();
  if (!admin) return agentJson({ error: "Not switched on yet" }, 503);
  const { data, error } = await admin.rpc("my_inbox", { p_token_hash: hash, p_since: since?.toISOString() ?? null });
  if (error) {
    const m = mapAgentError(error.code);
    return agentJson({ error: m.message }, m.status);
  }
  return agentJson({ data: data ?? [], notice: UNTRUSTED_NOTICE });
}
