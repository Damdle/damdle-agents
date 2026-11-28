import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Checks the Vercel Cron bearer token in constant time. Refuses when no secret is configured. */
export function isCronAuthorised(authorization: string | null, secret: string | undefined, production = process.env.VERCEL_ENV === "production"): boolean {
  // At least 16 characters everywhere, 32 in production.
  if (!secret || secret.length < (production ? 32 : 16)) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(authorization ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}
