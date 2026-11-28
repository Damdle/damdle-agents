import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notifyByEmail } from "@/lib/email/notify";

/** Tell the owner something is waiting. The email names the agent and carries nothing it wrote. */
export async function notifyOwnerOfApproval(admin: SupabaseClient, approvalId: string): Promise<void> {
  const { data: notice } = await admin.rpc("approval_notice", { p_id: approvalId });
  const row = Array.isArray(notice) ? notice[0] : null;
  if (row?.owner_profile_id) {
    await notifyByEmail({ kind: "agent_request", recipientId: row.owner_profile_id, actorLabel: `@${row.handle}`, subjectId: String(row.handle), path: "/overseer" });
  }
}
