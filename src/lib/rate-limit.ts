import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

/** Who is calling, as far as the platform tells us (Vercel sets x-forwarded-for). */
export async function callerIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
}

const hash = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 32);

export type Limit = { action: string; who: string; limit: number; windowSeconds: number };

/**
 * Counts this attempt and says whether it is allowed. Each limit is stored under a hash, so no address
 * or email is kept. If the counter can't be reached we allow the attempt: the database's own auth limits
 * still apply, and a counter outage must not lock everyone out.
 */
export async function allowAttempts(limits: Limit[]): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return true;
  for (const l of limits) {
    const { data, error } = await admin.rpc("claim_auth_attempt", {
      p_key: `${l.action}:${hash(l.who.toLowerCase())}`,
      p_limit: l.limit,
      p_window_seconds: l.windowSeconds,
    });
    if (!error && data === false) return false;
  }
  return true;
}
