/**
 * Who is calling? A token from Damdle's OAuth server (Supabase Auth) says which app it was issued to in its `client_id`
 * claim. The signature has already been checked by Supabase Auth by the time this runs, so this only reads the claims.
 */
export type TokenClaims = { clientId: string | null; issuedAt: number | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function claimsOf(accessToken: string): TokenClaims {
  const none: TokenClaims = { clientId: null, issuedAt: null };
  const part = accessToken.split(".")[1];
  if (!part || accessToken.split(".").length !== 3) return none;
  try {
    const json = JSON.parse(Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")) as { client_id?: unknown; iat?: unknown };
    return {
      clientId: typeof json.client_id === "string" && UUID.test(json.client_id) ? json.client_id.toLowerCase() : null,
      issuedAt: typeof json.iat === "number" && Number.isFinite(json.iat) ? json.iat : null,
    };
  } catch {
    return none;
  }
}
