import "server-only";

/**
 * Secret that signs unsubscribe links. In production it must be its own value (at least 32 characters
 * and different from the cron secret), so one leaked secret never covers both. Elsewhere it falls back
 * to the cron secret to keep local setups simple. Returns null when unusable, which stops mail going out.
 */
export function digestSecret(env: Record<string, string | undefined> = process.env) {
  const own = env.DIGEST_SIGNING_SECRET?.trim();
  if (env.VERCEL_ENV === "production") {
    if (!own || own.length < 32 || own === env.CRON_SECRET?.trim()) return null;
    return own;
  }
  return own || env.CRON_SECRET?.trim() || null;
}
