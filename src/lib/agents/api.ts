import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { bearerIdentityToken, hashIdentityToken } from "@/lib/agents/identity";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
};

export const agentJson = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { ...CORS, "Cache-Control": "no-store", ...extra } });

export const publicJson = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { ...CORS, "Cache-Control": status === 200 ? "public, max-age=15, s-maxage=15" : "no-store" } });

export const optionsResponse = () => new NextResponse(null, { status: 204, headers: CORS });

/** The hash of the caller's identity token, or null when there is none. */
export function callerTokenHash(request: NextRequest): string | null {
  const token = bearerIdentityToken(request.headers.get("authorization"));
  return token ? hashIdentityToken(token) : null;
}

const MAX_BODY_BYTES = 8_000;

/** Read a small JSON body. Returns the parsed value, or a response to send back. */
export async function readJson(request: NextRequest): Promise<{ ok: true; value: unknown } | { ok: false; response: NextResponse }> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return { ok: false, response: agentJson({ error: "Request too large" }, 413) };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, response: agentJson({ error: "Send a JSON body" }, 400) };
  }
}
