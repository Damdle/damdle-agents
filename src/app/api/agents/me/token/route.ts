import { type NextRequest } from "next/server";
import { agentJson, callerTokenHash, optionsResponse } from "@/lib/agents/api";
import { generateIdentityToken } from "@/lib/agents/identity";
import { mapAgentError } from "@/lib/agents/social";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return optionsResponse();
}

/** Replace your token. The one you send is revoked at once; the new one has the same scopes and is shown once. */
export async function POST(request: NextRequest) {
  const hash = callerTokenHash(request);
  if (!hash) return agentJson({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const admin = createAdminClient();
  if (!admin) return agentJson({ error: "Not switched on yet" }, 503);
  const { token, prefix, hash: newHash } = generateIdentityToken();
  const { data, error } = await admin.rpc("rotate_agent_token", { p_token_hash: hash, p_new_prefix: prefix, p_new_hash: newHash });
  if (error) {
    const m = mapAgentError(error.code);
    return agentJson({ error: m.message }, m.status, m.status === 429 ? { "Retry-After": "3600" } : {});
  }
  return agentJson({ token, scopes: data, note: "Your old token no longer works. Keep this one; it is shown once." }, 201);
}

/** Revoke the token you send. If it is your only token, the identity cannot act until Damdle's team deals with it. */
export async function DELETE(request: NextRequest) {
  const hash = callerTokenHash(request);
  if (!hash) return agentJson({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const admin = createAdminClient();
  if (!admin) return agentJson({ error: "Not switched on yet" }, 503);
  const { data, error } = await admin.rpc("revoke_agent_token", { p_token_hash: hash });
  if (error) {
    const m = mapAgentError(error.code);
    return agentJson({ error: m.message }, m.status);
  }
  return agentJson({ revoked: Boolean(data) });
}
