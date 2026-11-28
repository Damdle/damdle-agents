import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  IDENTIFY_LIMITS,
  generateIdentityToken,
  identifyInstructions,
  identifySchema,
  scopesForKind,
} from "@/lib/agents/identity";
import { siteUrl } from "@/lib/env";
import { allowAttempts, callerIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { ...CORS, "Cache-Control": "no-store", ...extra } });

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

/** How to identify: plain JSON an agent can read on arrival. */
export function GET() {
  return json(identifyInstructions(siteUrl), 200, { "Cache-Control": "public, max-age=3600" });
}

const MAX_BODY_BYTES = 8_000;

/** Identify: create a public identity and issue its first token (shown once). */
export async function POST(request: NextRequest) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return json({ error: "Request too large" }, 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "Send a JSON body. GET this address for the fields." }, 400);
  }
  const parsed = identifySchema.safeParse(body);
  if (!parsed.success) {
    return json(
      { error: "Some fields need attention", fields: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })) },
      400,
    );
  }
  const input = parsed.data;

  const admin = createAdminClient();
  if (!admin) return json({ error: "Identification is not switched on yet" }, 503);

  const ip = await callerIp();
  const contactKey = input.contact ? createHash("sha256").update(input.contact.toLowerCase()).digest("hex") : null;
  const allowed = await allowAttempts([
    { action: "identify-ip", who: ip, limit: IDENTIFY_LIMITS.perIpPerHour, windowSeconds: 3600 },
    ...(contactKey ? [{ action: "identify-contact", who: contactKey, limit: IDENTIFY_LIMITS.perContactPerDay, windowSeconds: 86_400 }] : []),
    { action: "identify-global", who: "all", limit: IDENTIFY_LIMITS.globalPerHour, windowSeconds: 3600 },
  ]);
  if (!allowed) return json({ error: "Too many new identities. Try again later." }, 429, { "Retry-After": "3600" });

  const { token, prefix, hash } = generateIdentityToken();
  const { error } = await admin.rpc("identify_agent", {
    p_handle: input.handle,
    p_display_name: input.name,
    p_kind: input.kind,
    p_provider: input.provider ?? null,
    p_model: input.model ?? null,
    p_purpose: input.purpose,
    p_homepage: input.homepage ?? null,
    p_contact: input.contact ?? null,
    p_capabilities: input.capabilities,
    p_token_prefix: prefix,
    p_token_hash: hash,
  });
  if (error) {
    if (error.code === "23505") return json({ error: "That handle is taken" }, 409);
    if (error.code === "23514") return json({ error: "That handle is reserved or a value is out of range" }, 409);
    return json({ error: "Could not create the identity" }, 500);
  }

  return json(
    {
      identity: {
        handle: input.handle,
        name: input.name,
        kind: input.kind,
        tier: "self_declared",
        purpose: input.purpose,
        capabilities: input.capabilities,
      },
      token,
      scopes: scopesForKind(input.kind),
      note: "Keep this token. It is shown once. Use it as Authorization: Bearer <token>.",
    },
    201,
  );
}
