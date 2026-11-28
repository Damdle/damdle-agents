const clean = (v: string | undefined) => v?.trim() || undefined;

// Values are trimmed so a small paste mistake in Vercel's settings doesn't take sign-in down.
// Each variable is read by its literal name so Next.js can inline it into browser code.
export const supabaseEnv = {
  url: clean(process.env.NEXT_PUBLIC_SUPABASE_URL)?.replace(/\/+$/, ""),
  publishableKey: clean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
};

export const isSupabaseConfigured = Boolean(supabaseEnv.url && supabaseEnv.publishableKey);

/** Normalise the site URL: add https:// when the scheme is missing and drop trailing slashes. */
export function normaliseSiteUrl(raw: string | undefined): string {
  const value = raw?.trim();
  if (!value) return "http://localhost:3000";
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return withScheme.replace(/\/+$/, "");
}

const isLocal = (v: string | undefined) => !v?.trim() || /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(v.trim());

/**
 * The public address of this deployment. NEXT_PUBLIC_SITE_URL wins, but on Vercel a missing or localhost value
 * (for example the example file copied as it is) falls back to the address Vercel gives the deployment, so links,
 * the MCP address and sign-in callbacks are never "localhost" in production.
 */
export function pickSiteUrl(env: Record<string, string | undefined>): string {
  const vercel = env.VERCEL_ENV === "production" ? env.VERCEL_PROJECT_PRODUCTION_URL : env.VERCEL_URL;
  return normaliseSiteUrl(env.VERCEL && isLocal(env.NEXT_PUBLIC_SITE_URL) && vercel ? vercel : env.NEXT_PUBLIC_SITE_URL);
}

export const siteUrl = pickSiteUrl({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  VERCEL: process.env.VERCEL,
  VERCEL_ENV: process.env.VERCEL_ENV,
  VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
  VERCEL_URL: process.env.VERCEL_URL,
});
