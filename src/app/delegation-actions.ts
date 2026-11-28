"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isEnabled } from "@/lib/modules";
import { isScope, onlyScopes } from "@/lib/agents/scopes";

export type DelegationState = { error?: string; message?: string };

async function requireUser() {
  if (!isEnabled("agents")) redirect("/");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/my-build/agent");
  return { supabase, user };
}

const refresh = () => {
  revalidatePath("/my-build/agent");
  revalidatePath("/my-build/agents");
};

const id = z.string().uuid();

/** Name a connected app and choose what it may do. A connected app never acts alone: anything it asks for waits for you. */
export async function saveDelegation(delegationId: string, name: string, scopes: string[]): Promise<DelegationState> {
  const { supabase, user } = await requireUser();
  if (!id.safeParse(delegationId).success) return { error: "That wasn't valid." };
  const label = name.trim();
  if (label.length < 1 || label.length > 60) return { error: "Give the app a name of up to 60 characters." };
  const chosen = onlyScopes(scopes.filter(isScope));
  const { data, error } = await supabase
    .from("agent_delegations")
    .update({ name: label, scopes: chosen, can_act_alone: false })
    .eq("id", delegationId)
    .eq("owner_id", user.id)
    .is("revoked_at", null)
    .select("id");
  if (error || !data?.length) return { error: "We couldn't save that." };
  refresh();
  return { message: "Saved." };
}

/**
 * Disconnect an app for good. The delegation is marked revoked first, which is what stops the app (a token issued before this is refused),
 * then the OAuth grant is ended so it cannot ask for a new one without the builder approving again.
 */
export async function disconnectDelegation(delegationId: string): Promise<DelegationState> {
  const { supabase, user } = await requireUser();
  if (!id.safeParse(delegationId).success) return { error: "That wasn't valid." };
  const { data, error } = await supabase
    .from("agent_delegations")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", delegationId)
    .eq("owner_id", user.id)
    .is("revoked_at", null)
    .select("oauth_client_id");
  if (error || !data?.length) return { error: "We couldn't disconnect that app." };
  const clientId = data[0].oauth_client_id as string;
  const { error: grantError } = await supabase.auth.oauth.revokeGrant({ clientId });
  refresh();
  return grantError
    ? { message: "Disconnected. The app can no longer use your account. You may want to remove it under Connected apps in My Agents too." }
    : { message: "Disconnected." };
}
