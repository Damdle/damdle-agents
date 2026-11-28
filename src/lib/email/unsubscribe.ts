import { createHmac, timingSafeEqual } from "node:crypto";

/** Signed, non-expiring unsubscribe tokens so a link in an email works without signing in. */
export function unsubscribeToken(userId: string, secret: string) {
  return createHmac("sha256", secret).update(`digest-unsubscribe:${userId}`).digest("base64url");
}

export function verifyUnsubscribeToken(userId: string, token: string, secret: string) {
  const expected = Buffer.from(unsubscribeToken(userId, secret));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function unsubscribeUrl(siteUrl: string, userId: string, secret: string) {
  const url = new URL("/api/unsubscribe", siteUrl);
  url.searchParams.set("u", userId);
  url.searchParams.set("t", unsubscribeToken(userId, secret));
  return url.toString();
}
