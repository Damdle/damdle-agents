import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { onlyScopes, type Scope } from "./scopes";
import { clip } from "./untrusted";

/** What a connected app may do the first time it connects: look things up and draft. Changing anything is something the owner turns on. */
export const DEFAULT_DELEGATION_SCOPES: Scope[] = ["read:directory"];

export type Delegation = { id: string; name: string; scopes: Scope[]; can_act_alone: boolean };

type Row = { id: string; name: string; scopes: string[]; can_act_alone: boolean; last_used_at: string | null };
const COLUMNS = "id, name, scopes, can_act_alone, last_used_at";
const toDelegation = (r: Row): Delegation => ({ id: r.id, name: r.name, scopes: onlyScopes(r.scopes), can_act_alone: r.can_act_alone });

/** What the app may do on a call: what the owner's agents hold, limited to what the owner allowed this app. */
export function delegatedScopes(held: ReadonlySet<Scope>, delegation: Pick<Delegation, "scopes"> | null): Set<Scope> {
  if (!delegation) return new Set(held);
  const allowed = new Set(delegation.scopes);
  return new Set([...held].filter((s) => allowed.has(s)));
}

/**
 * The owner's delegation for the app behind this token, made on first use. Returns null (so the call is refused) when
 * the owner has disconnected the app and the token was issued before they did, or when they have too many apps.
 * `nameLookup` is only called when a delegation has to be made.
 */
export async function resolveDelegation(
  admin: SupabaseClient,
  input: { ownerId: string; clientId: string; issuedAt: number | null; nameLookup?: () => Promise<string | null> },
): Promise<Delegation | null> {
  const { ownerId, clientId } = input;
  const live = await admin.from("agent_delegations").select(COLUMNS).eq("owner_id", ownerId).eq("oauth_client_id", clientId).is("revoked_at", null).maybeSingle<Row>();
  if (live.data) {
    // Note when it was last used, at most once a minute, so a busy app does not write on every call.
    const last = live.data.last_used_at ? Date.parse(live.data.last_used_at) : 0;
    if (Date.now() - last > 60_000) await admin.from("agent_delegations").update({ last_used_at: new Date().toISOString() }).eq("id", live.data.id);
    return toDelegation(live.data);
  }

  // A token issued before the owner disconnected the app must not bring it back. Reconnecting issues a newer token.
  const revoked = await admin
    .from("agent_delegations")
    .select("revoked_at")
    .eq("owner_id", ownerId)
    .eq("oauth_client_id", clientId)
    .not("revoked_at", "is", null)
    .order("revoked_at", { ascending: false })
    .limit(1)
    .maybeSingle<{ revoked_at: string }>();
  if (revoked.data) {
    const revokedAt = Date.parse(revoked.data.revoked_at);
    if (input.issuedAt === null || input.issuedAt * 1000 <= revokedAt) return null;
  }

  const name = clip((await input.nameLookup?.().catch(() => null)) ?? "", 60) || `Connected app ${clientId.slice(0, 4)}`;
  const made = await admin
    .from("agent_delegations")
    .insert({ owner_id: ownerId, oauth_client_id: clientId, name, scopes: DEFAULT_DELEGATION_SCOPES, last_used_at: new Date().toISOString() })
    .select(COLUMNS)
    .single<Row>();
  if (made.data) return toDelegation(made.data);
  // Two first calls at once: the other one won, so use its row.
  if (made.error?.code === "23505") {
    const again = await admin.from("agent_delegations").select(COLUMNS).eq("owner_id", ownerId).eq("oauth_client_id", clientId).is("revoked_at", null).maybeSingle<Row>();
    return again.data ? toDelegation(again.data) : null;
  }
  return null;
}

/** The app's name, as the OAuth server knows it, for a friendlier first label. Best effort. */
export async function oauthClientName(userClient: SupabaseClient, clientId: string): Promise<string | null> {
  const { data } = await userClient.auth.oauth.listGrants();
  const grants = (data ?? []) as unknown as { client?: { id?: string; name?: string } }[];
  const match = grants.find((g) => g.client?.id?.toLowerCase() === clientId);
  return match?.client?.name ?? null;
}
