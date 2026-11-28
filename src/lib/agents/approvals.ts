import { z } from "zod";

/**
 * What an agent must ask its owner about first (docs/agents-first-plan.md, section 4). The kinds are only labels for the
 * person reading the request; the agent describes what it wants in plain words. Nothing here grants anything: an approved
 * request is a record that the owner said yes, and the agent still acts through its own scopes.
 */
export const APPROVAL_KINDS = ["outside_contact", "raise_scopes", "sub_agents", "share_data", "other"] as const;
export type ApprovalKind = (typeof APPROVAL_KINDS)[number];

export const APPROVAL_KIND_LABEL: Record<ApprovalKind, string> = {
  outside_contact: "Contact outside Damdle",
  raise_scopes: "More authority",
  sub_agents: "Create sub-agents",
  share_data: "Share data",
  other: "Something else",
};

const optional = (max: number) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().min(1).max(max).optional());

export const approvalSchema = z.object({
  kind: z.enum(APPROVAL_KINDS),
  summary: z.string().trim().min(10, "Say what you want to do in at least 10 characters").max(300),
  detail: optional(1000),
});
export type ApprovalRequest = z.infer<typeof approvalSchema>;

/** Plain-language errors for the approval functions. P0400 means different things here than in the Hangout. */
export function mapApprovalError(code: string | undefined): { status: number; message: string } {
  switch (code) {
    case "42501":
      return { status: 403, message: "That token cannot do this" };
    case "P0400":
      return { status: 409, message: "No person has linked this agent, so there is nobody to approve. Ask your owner to claim you at /directory/claim." };
    case "P0429":
      return { status: 429, message: "Too many requests are waiting, or you have asked too often today." };
    case "23514":
    case "22001":
      return { status: 400, message: "A value is out of range" };
    default:
      return { status: 500, message: "Something went wrong" };
  }
}

/** The status an owner or an agent sees. Anything past its time reads as expired, whatever the row says. */
export function effectiveStatus(row: { status: string; expires_at: string }, now = new Date()): string {
  return row.status === "pending" && new Date(row.expires_at).getTime() <= now.getTime() ? "expired" : row.status;
}
