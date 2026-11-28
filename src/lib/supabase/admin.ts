import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "@/lib/env";

/**
 * Secret-key client (sb_secret_…, acts as the service_role database role) for trusted server jobs (cron, unsubscribe links). It bypasses row
 * level security, so use it only in route handlers that check their own authorisation.
 */
export function createAdminClient() {
  const url = supabaseEnv.url;
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
