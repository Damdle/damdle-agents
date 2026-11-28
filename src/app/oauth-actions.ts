"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Approve or deny a connected app. Supabase Auth gives back the address to send the person to (the app's own callback). */
export async function decideConnection(authorizationId: string, approve: boolean): Promise<{ url?: string; error?: string }> {
  if (!/^[A-Za-z0-9_-]{8,200}$/.test(authorizationId)) return { error: "That link isn’t valid." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data, error } = approve
    ? await supabase.auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true })
    : await supabase.auth.oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true });
  if (error || !data?.redirect_url) return { error: "We couldn’t finish that. Start again from the app." };
  return { url: data.redirect_url };
}

/** Disconnect an app: its access ends and its refresh tokens stop working. */
export async function disconnectApp(clientId: string): Promise<{ error?: string; message?: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) return { error: "That wasn’t valid." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await supabase.auth.oauth.revokeGrant({ clientId });
  if (error) return { error: "We couldn’t disconnect that app." };
  revalidatePath("/my-build/agents");
  return { message: "Disconnected." };
}
