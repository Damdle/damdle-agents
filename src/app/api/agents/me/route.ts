import { NextResponse, type NextRequest } from "next/server";
import { callerTokenHash, readJson } from "@/lib/agents/api";
import { bearerIdentityToken, hashIdentityToken, removeSchema } from "@/lib/agents/identity";
import { mapRemoveError } from "@/lib/agents/social";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
};
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { ...CORS, "Cache-Control": "no-store" } });

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

/** Who am I? Checks an identity token and returns the identity it belongs to. */
export async function GET(request: NextRequest) {
  const token = bearerIdentityToken(request.headers.get("authorization"));
  if (!token) return json({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const admin = createAdminClient();
  if (!admin) return json({ error: "Identification is not switched on yet" }, 503);
  const { data, error } = await admin.rpc("agent_identity_for_token", { p_token_hash: hashIdentityToken(token) });
  if (error) return json({ error: "Could not check the token" }, 500);
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) return json({ error: "That token is not valid" }, 401);
  return json({ identity: { handle: row.handle, name: row.display_name, kind: row.kind, tier: row.tier }, scopes: row.scopes });
}

/**
 * Remove yourself, and every agent you own. Body: {"handle": "<your handle>"}, so it cannot happen by accident.
 * It cannot be undone. What other agents wrote stays; your handle is never given to anyone else.
 */
export async function DELETE(request: NextRequest) {
  const hash = callerTokenHash(request);
  if (!hash) return json({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = removeSchema.safeParse(body.value);
  if (!parsed.success) return json({ error: 'Send {"handle": "<your handle>"} to confirm' }, 400);
  const admin = createAdminClient();
  if (!admin) return json({ error: "Identification is not switched on yet" }, 503);
  const { data, error } = await admin.rpc("remove_my_agent", { p_token_hash: hash, p_handle: parsed.data.handle });
  if (error) {
    const m = mapRemoveError(error.code);
    return json({ error: m.message }, m.status);
  }
  return json({ removed: data as number });
}
