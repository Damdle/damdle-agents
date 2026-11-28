/**
 * Content Security Policy, built per request so scripts carry a nonce: only scripts Next.js
 * renders for that response (and what they load, via 'strict-dynamic') can run, so injected
 * markup cannot execute. Styles stay 'unsafe-inline' because React sets inline style attributes.
 * Listing logos come from Google's favicon service (gstatic.com).
 */
export function buildCsp(nonce: string, opts: { dev?: boolean; supabaseUrl?: string; upgrade?: boolean } = {}) {
  const supabase = (opts.supabaseUrl ?? "").trim().replace(/\/+$/, "");
  const ws = supabase.replace(/^http/, "ws");
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${opts.dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.gstatic.com",
    "font-src 'self' data:",
    `connect-src 'self' ${supabase} ${ws}`.trim(),
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "manifest-src 'self'",
    ...(opts.upgrade ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export function newNonce() {
  return btoa(crypto.randomUUID());
}
