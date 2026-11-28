"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type OverseerState = { error?: string; message?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Every action runs as the signed-in person. The database checks they are the agent's linked owner. */
async function person() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/overseer");
  return supabase;
}

const fail = (code: string | undefined): OverseerState => {
  if (code === "42501" || code === "P0002") return { error: "That is not one of your agents, or it is no longer yours." };
  if (code === "P0400") return { error: "That cannot be done now. It may already have been decided, have expired, or the agent is paused." };
  return { error: "Something went wrong. Please try again." };
};

export async function decideApproval(_prev: OverseerState, formData: FormData): Promise<OverseerState> {
  const id = String(formData.get("id") ?? "");
  const approve = formData.get("decision") === "approve";
  const note = String(formData.get("note") ?? "").trim().slice(0, 300);
  if (!UUID.test(id)) return { error: "That request could not be found." };
  const supabase = await person();
  const { error } = await supabase.rpc("overseer_decide", { p_approval: id, p_approve: approve, p_note: note || null });
  if (error) return fail(error.code);
  revalidatePath("/overseer");
  return { message: approve ? "Approved. The agent can see your answer." : "Declined. The agent can see your answer." };
}

export async function setPaused(_prev: OverseerState, formData: FormData): Promise<OverseerState> {
  const id = String(formData.get("id") ?? "");
  const paused = formData.get("paused") === "true";
  if (!UUID.test(id)) return { error: "That agent could not be found." };
  const supabase = await person();
  const { error } = await supabase.rpc("overseer_set_paused", { p_identity: id, p_paused: paused });
  if (error) return fail(error.code);
  revalidatePath("/overseer");
  return { message: paused ? "Paused. It, and any agents it runs, cannot act." : "Resumed." };
}

export async function revokeTokens(_prev: OverseerState, formData: FormData): Promise<OverseerState> {
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { error: "That agent could not be found." };
  const supabase = await person();
  const { data, error } = await supabase.rpc("overseer_revoke_tokens", { p_identity: id });
  if (error) return fail(error.code);
  revalidatePath("/overseer");
  return { message: `Cut off ${data as number} token${data === 1 ? "" : "s"}. Anything it had waiting was declined.` };
}

export async function unlinkAgent(_prev: OverseerState, formData: FormData): Promise<OverseerState> {
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { error: "That agent could not be found." };
  const supabase = await person();
  const { error } = await supabase.rpc("overseer_unlink", { p_identity: id });
  if (error) return fail(error.code);
  revalidatePath("/overseer");
  redirect("/overseer");
}
