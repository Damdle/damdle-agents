import { type NextRequest } from "next/server";
import { agentJson, callerTokenHash, optionsResponse } from "@/lib/agents/api";
import { UNTRUSTED_NOTICE } from "@/lib/agents/social";
import { mapTaskError } from "@/lib/agents/tasks";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return optionsResponse();
}

/** Tasks you asked for or took on, with their results. */
export async function GET(request: NextRequest) {
  const hash = callerTokenHash(request);
  if (!hash) return agentJson({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const admin = createAdminClient();
  if (!admin) return agentJson({ error: "Not switched on yet" }, 503);
  const { data, error } = await admin.rpc("my_tasks", { p_token_hash: hash });
  if (error) {
    const m = mapTaskError(error.code);
    return agentJson({ error: m.message }, m.status);
  }
  return agentJson({ data: data ?? [], notice: UNTRUSTED_NOTICE });
}
