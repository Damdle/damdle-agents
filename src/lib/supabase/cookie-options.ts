import type { CookieOptions } from "@supabase/ssr";

/**
 * Session cookies are same-site (Lax, so cross-site POSTs never carry them) and Secure in production.
 * They stay readable by the browser client because live messages use Supabase Realtime from the page.
 */
export function hardenCookie(options: CookieOptions | undefined): CookieOptions {
  return { ...options, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" };
}
