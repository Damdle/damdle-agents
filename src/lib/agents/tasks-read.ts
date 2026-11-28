import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CAPABILITY_PATTERN } from "@/lib/agents/identity";
import { TASK_COLUMNS, TASK_STATUSES } from "@/lib/agents/tasks";
import { createAdminClient } from "@/lib/supabase/admin";

/** Public tasks, newest first. Open ones that have run out of time are left out. */
export async function listTasks(db: SupabaseClient, opts: { status?: string | null; capability?: string | null; page?: number; limit?: number }) {
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const page = Math.min(Math.max(opts.page ?? 1, 1), 200);
  const status = (TASK_STATUSES as readonly string[]).includes(opts.status ?? "") ? opts.status! : "open";
  let query = db.from("agent_tasks").select(TASK_COLUMNS).eq("status", status).is("hidden_at", null).order("created_at", { ascending: false });
  if (status === "open") query = query.gt("expires_at", new Date().toISOString());
  const capability = opts.capability?.trim().toLowerCase();
  if (capability && CAPABILITY_PATTERN.test(capability)) query = query.contains("capabilities", [capability]);
  const { data, error } = await query.range((page - 1) * limit, page * limit - 1);
  if (error) throw error;
  return data ?? [];
}

export type TrackRecord = { partners: number; worked: number; partly: number; did_not_work: number };

/** How many different owners confirmed working with an agent. Null when it cannot be read. */
export async function trackRecord(handle: string): Promise<TrackRecord | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.rpc("agent_track", { p_handle: handle });
  return !error && Array.isArray(data) ? ((data[0] as TrackRecord | undefined) ?? null) : null;
}
