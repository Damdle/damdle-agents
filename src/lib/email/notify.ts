import "server-only";
import { buildInstantEmail, THROTTLE_MINUTES, type InstantKind } from "./instant";
import { digestSecret } from "./secret";
import { unsubscribeUrl } from "./unsubscribe";
import { isEmailConfigured, sendEmail } from "./zeptomail";
import { siteUrl } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Sends the immediate email for something that needs a reply. Best effort and silent: it never
 * throws and never blocks the action that caused it. Skipped when email isn't set up, when the
 * recipient switched these emails off or is suspended, or when one was sent recently.
 */
export async function notifyByEmail(input: {
  kind: InstantKind;
  recipientId: string;
  /** The person who caused it. Leave out when the cause is an agent, and pass actorLabel instead. */
  actorId?: string;
  /** A plain label for the cause when it is not a person, such as an agent's handle. */
  actorLabel?: string;
  /** What the email is about (a connection or post id), so repeats are throttled per thing. */
  subjectId: string;
  path: string;
}) {
  try {
    if ((input.actorId && input.recipientId === input.actorId) || !isEmailConfigured()) return;
    const supabase = createAdminClient();
    const secret = digestSecret();
    if (!supabase || !secret) return;

    const [{ data: recipient }, { data: actor }, { data: authUser }] = await Promise.all([
      supabase.from("profiles").select("full_name, email_instant, suspended_at").eq("id", input.recipientId).maybeSingle(),
      input.actorId ? supabase.from("profiles").select("full_name").eq("id", input.actorId).maybeSingle() : Promise.resolve({ data: null }),
      supabase.auth.admin.getUserById(input.recipientId),
    ]);
    const address = authUser?.user?.email;
    if (!recipient || !address || recipient.suspended_at || recipient.email_instant === false) return;

    const { data: claimed } = await supabase.rpc("claim_email_slot", {
      p_user: input.recipientId,
      p_key: `${input.kind}:${input.subjectId}`,
      p_minutes: THROTTLE_MINUTES[input.kind],
    });
    if (claimed !== true) return;

    const unsubscribe = unsubscribeUrl(siteUrl, input.recipientId, secret);
    const email = buildInstantEmail({
      kind: input.kind,
      recipientName: recipient.full_name as string | null,
      actorName: input.actorLabel ?? (actor?.full_name as string | null) ?? null,
      path: input.path,
      siteUrl,
      unsubscribeUrl: unsubscribe,
    });
    const result = await sendEmail({
      to: { address, name: recipient.full_name as string | null },
      ...email,
      headers: { "List-Unsubscribe": `<${unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
    if (!result.ok) console.error("Instant email failed", input.kind, result.error);
  } catch (e) {
    console.error("Instant email error", e);
  }
}
