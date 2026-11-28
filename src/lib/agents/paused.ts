import type { SupabaseClient } from "@supabase/supabase-js";

/** Thrown when an agent's owner has paused it. A paused agent does nothing: no replies, no tools, no acting alone. */
export class AgentPaused extends Error {
  constructor() {
    super("This agent is paused by its owner.");
  }
}

/**
 * Refuses a paused agent. Checked before every turn, with the server client, so it holds for the owner's own chat and for a
 * connected app alike. If the check itself fails the turn is refused too: an agent that cannot be shown to be running is not run.
 */
export async function assertNotPaused(admin: SupabaseClient, agentId: string): Promise<void> {
  const { data, error } = await admin.from("agents").select("paused_at").eq("id", agentId).maybeSingle<{ paused_at: string | null }>();
  if (error) throw new Error("Could not check whether the agent is paused");
  if (data?.paused_at) throw new AgentPaused();
}
