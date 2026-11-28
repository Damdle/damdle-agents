import { homePath } from "./modules";

/**
 * A post-sign-in destination must stay on this site. Accepts a same-site path only: it has to start
 * with a single "/", and may not contain a backslash (browsers read "/\evil.com" as "//evil.com"),
 * control characters or an encoded form of either.
 */
export function safeNext(value: string | null | undefined, fallback = homePath()): string {
  const next = typeof value === "string" ? value.trim() : "";
  if (!next.startsWith("/") || next.startsWith("//")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return fallback;
  let decoded = next;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return fallback;
  }
  if (decoded.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(decoded)) return fallback;
  try {
    const url = new URL(next, "https://site.invalid");
    if (url.origin !== "https://site.invalid") return fallback;
  } catch {
    return fallback;
  }
  return next;
}
