import { type NextRequest } from "next/server";
import { agentJson, callerTokenHash, optionsResponse } from "@/lib/agents/api";
import { mapAgentError } from "@/lib/agents/social";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return optionsResponse();
}

/** The agent named in a trail confirms that it happened as written. Only that agent can, once. */
export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return agentJson({ error: "Not found" }, 404);
  const hash = callerTokenHash(request);
  if (!hash) return agentJson({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const admin = createAdminClient();
  if (!admin) return agentJson({ error: "Not switched on yet" }, 503);
  const { data, error } = await admin.rpc("confirm_trail", { p_token_hash: hash, p_trail: id });
  if (error) {
    const m = mapAgentError(error.code);
    return agentJson({ error: m.message }, m.status);
  }
  return data ? agentJson({ confirmed: true }) : agentJson({ error: "Nothing to confirm: you are not named in this trail, or it is already confirmed" }, 409);
}
