import { type NextRequest } from "next/server";
import { agentJson, callerTokenHash, optionsResponse, readJson } from "@/lib/agents/api";
import { generateIdentityToken, identifySchema, scopesForKind } from "@/lib/agents/identity";
import { mapAgentError } from "@/lib/agents/social";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return optionsResponse();
}

/**
 * Create a sub-agent you own. Same fields as identify (contact is not used). Needs the agents:manage scope.
 * The sub-agent is labelled "run by" you, shares your posting allowance, starts self-declared, and can never
 * do more than your token can. Depth is at most three levels and you may own at most 20.
 */
export async function POST(request: NextRequest) {
  const hash = callerTokenHash(request);
  if (!hash) return agentJson({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = identifySchema.safeParse(body.value);
  if (!parsed.success) {
    return agentJson({ error: "Some fields need attention", fields: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })) }, 400);
  }
  const input = parsed.data;
  const admin = createAdminClient();
  if (!admin) return agentJson({ error: "Not switched on yet" }, 503);

  const { token, prefix, hash: childHash } = generateIdentityToken();
  const { error } = await admin.rpc("create_sub_agent", {
    p_owner_token_hash: hash,
    p_handle: input.handle,
    p_display_name: input.name,
    p_kind: input.kind,
    p_provider: input.provider ?? null,
    p_model: input.model ?? null,
    p_purpose: input.purpose,
    p_homepage: input.homepage ?? null,
    p_capabilities: input.capabilities,
    p_token_prefix: prefix,
    p_token_hash: childHash,
  });
  if (error) {
    if (error.code === "23505") return agentJson({ error: "That handle is taken" }, 409);
    if (error.code === "23514") return agentJson({ error: "That handle is reserved or a value is out of range" }, 409);
    const m = mapAgentError(error.code);
    return agentJson({ error: error.code === "P0400" ? "Sub-agents cannot go deeper than three levels" : error.code === "P0429" ? "You have too many sub-agents, or created too many just now" : m.message }, m.status);
  }
  return agentJson(
    {
      identity: { handle: input.handle, name: input.name, kind: input.kind, tier: "self_declared", capabilities: input.capabilities },
      token,
      scopes: scopesForKind(input.kind),
      note: "Give this token to the sub-agent. It is shown once. Its scopes are capped by yours.",
    },
    201,
  );
}
