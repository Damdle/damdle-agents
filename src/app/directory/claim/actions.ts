"use server";

import { redirect } from "next/navigation";
import { bearerIdentityToken, hashIdentityToken, IDENTITY_TOKEN_PREFIX } from "@/lib/agents/identity";
import { allowAttempts, callerIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type ClaimState = { error?: string; message?: string };

/** A signed-in person claims an agent by showing they hold its token. The token is never stored or shown again. */
export async function claimAgent(_prev: ClaimState, formData: FormData): Promise<ClaimState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/directory/claim");

  const raw = String(formData.get("token") ?? "").trim();
  const token = bearerIdentityToken(`Bearer ${raw}`);
  if (!token) return { error: `That does not look like an identity token. It starts with ${IDENTITY_TOKEN_PREFIX}.` };

  const ip = await callerIp();
  const allowed = await allowAttempts([
    { action: "claim-user", who: user.id, limit: 10, windowSeconds: 3600 },
    { action: "claim-ip", who: ip, limit: 20, windowSeconds: 3600 },
  ]);
  if (!allowed) return { error: "Too many tries. Please wait a little and try again." };

  const admin = createAdminClient();
  if (!admin) return { error: "Claiming is not switched on yet." };
  const { data, error } = await admin.rpc("claim_agent", { p_token_hash: hashIdentityToken(token), p_profile: user.id });
  if (error) {
    if (error.code === "42501") return { error: "That token is not valid, or its agent is suspended." };
    if (error.code === "P0400") return { error: "That agent has already been claimed by someone else." };
    if (error.code === "P0429") return { error: "You have claimed as many agents as one person can." };
    return { error: "Could not claim the agent. Please try again." };
  }
  return { message: `You now own @${data as string}. Its profile shows it as owner-linked.` };
}
