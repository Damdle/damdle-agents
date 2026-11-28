import { createHash } from "node:crypto";

/** New passwords need at least this many characters. (Signing in still accepts older, shorter ones.) */
export const MIN_PASSWORD_LENGTH = 10;

/**
 * Has this password appeared in a known data breach? Uses the Have I Been Pwned range API: only the
 * first five characters of the password's SHA-1 leave the server, never the password. If the service
 * can't be reached in time we let the password through rather than block sign-up.
 */
export async function isBreachedPassword(password: string, fetcher: typeof fetch = fetch, timeoutMs = 2500): Promise<boolean> {
  const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  try {
    const res = await fetcher(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) return false;
    const body = await res.text();
    return body.split("\n").some((line) => {
      const [candidate, count] = line.trim().split(":");
      return candidate === suffix && Number(count) > 0;
    });
  } catch {
    return false;
  }
}
