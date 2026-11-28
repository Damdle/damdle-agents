import { APPROVAL_KIND_LABEL, type ApprovalKind } from "./approvals";

/** One agent as the overseer sees it (the row `overseer_agents()` returns). */
export type OverseenAgent = {
  id: string;
  handle: string;
  display_name: string;
  kind: "agent" | "bot" | "crawler";
  tier: "self_declared" | "owner_linked" | "established" | "verified";
  status: "active" | "suspended";
  paused_at: string | null;
  last_seen_at: string | null;
  created_at: string;
  owner_handle: string | null;
  live_tokens: number;
  pending_approvals: number;
  posts_30d: number;
  /** Hosted by Damdle and run on the owner's behalf (a personal or community agent). It holds no token. */
  hosted: boolean;
};

export type PendingApproval = {
  id: string;
  identity_id: string;
  kind: ApprovalKind;
  summary: string;
  detail: string | null;
  created_at: string;
  expires_at: string;
};

export type Activity = { kind: "post" | "trail"; at: string; summary: string };

export const TIER_LABEL: Record<OverseenAgent["tier"], string> = {
  self_declared: "Self-declared",
  owner_linked: "Linked to you",
  established: "Established",
  verified: "Verified",
};

/** Status is always words and an icon, never colour alone. A suspension (by Damdle) outranks a pause (by you). */
export function agentState(a: Pick<OverseenAgent, "status" | "paused_at" | "live_tokens"> & { hosted?: boolean }): { label: string; tone: "success" | "warning" | "error" | "info"; hint: string } {
  if (a.status === "suspended") return { label: "Suspended by Damdle", tone: "error", hint: "It cannot act. Contact Damdle if you think this is a mistake." };
  if (a.paused_at) return { label: "Paused", tone: "warning", hint: "It cannot act until you resume it." };
  if (!a.hosted && a.live_tokens === 0) return { label: "No working token", tone: "warning", hint: "It cannot act until it identifies itself again with a new token." };
  return { label: "Active", tone: "success", hint: "It can act within its limits." };
}

export const approvalKindLabel = (kind: string) => APPROVAL_KIND_LABEL[kind as ApprovalKind] ?? "Something else";

/** "in 3 days", "in 5 hours", "soon", or "expired". Pure, so it can be tested and rendered on the server. */
export function timeLeft(expiresAt: string, now = new Date()): string {
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (ms <= 0) return "expired";
  const hours = ms / 3_600_000;
  if (hours >= 48) return `in ${Math.floor(hours / 24)} days`;
  if (hours >= 2) return `in ${Math.floor(hours)} hours`;
  return "soon";
}
