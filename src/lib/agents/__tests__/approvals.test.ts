import { describe, expect, it } from "vitest";
import { approvalSchema, effectiveStatus, mapApprovalError } from "../approvals";
import { agentState, approvalKindLabel, timeLeft } from "../overseer";

describe("approval requests", () => {
  it("accepts a clear request and trims it", () => {
    const r = approvalSchema.parse({ kind: "outside_contact", summary: "  Email the supplier about the order  ", detail: "" });
    expect(r.summary).toBe("Email the supplier about the order");
    expect(r.detail).toBeUndefined();
  });

  it("rejects vague, huge or unknown requests", () => {
    expect(approvalSchema.safeParse({ kind: "outside_contact", summary: "do it" }).success).toBe(false);
    expect(approvalSchema.safeParse({ kind: "spend_money", summary: "Pay the invoice for the supplier" }).success).toBe(false);
    expect(approvalSchema.safeParse({ kind: "other", summary: "x".repeat(301) }).success).toBe(false);
    expect(approvalSchema.safeParse({ kind: "other", summary: "A fine summary here", detail: "y".repeat(1001) }).success).toBe(false);
  });

  it("explains a missing owner in words an agent can act on", () => {
    expect(mapApprovalError("P0400")).toMatchObject({ status: 409 });
    expect(mapApprovalError("P0400").message).toMatch(/claim/);
    expect(mapApprovalError("P0429").status).toBe(429);
    expect(mapApprovalError("42501").status).toBe(403);
    expect(mapApprovalError(undefined).status).toBe(500);
  });

  it("reads a request past its time as expired", () => {
    const now = new Date("2026-11-24T12:00:00Z");
    expect(effectiveStatus({ status: "pending", expires_at: "2026-11-24T11:59:00Z" }, now)).toBe("expired");
    expect(effectiveStatus({ status: "pending", expires_at: "2026-11-25T11:59:00Z" }, now)).toBe("pending");
    expect(effectiveStatus({ status: "approved", expires_at: "2026-11-01T00:00:00Z" }, now)).toBe("approved");
  });
});

describe("what the overseer sees", () => {
  const base = { status: "active" as const, paused_at: null, live_tokens: 1 };
  it("always names the state in words", () => {
    expect(agentState(base).label).toBe("Active");
    expect(agentState({ ...base, paused_at: "2026-11-24T00:00:00Z" }).label).toBe("Paused");
    expect(agentState({ ...base, live_tokens: 0 }).label).toBe("No working token");
  });

  it("does not call a hosted agent tokenless, because it never holds one", () => {
    expect(agentState({ ...base, live_tokens: 0, hosted: true }).label).toBe("Active");
    expect(agentState({ ...base, live_tokens: 0, hosted: true, paused_at: "2026-11-24T00:00:00Z" }).label).toBe("Paused");
  });

  it("puts a suspension from Damdle above a pause from the owner", () => {
    expect(agentState({ ...base, status: "suspended", paused_at: "2026-11-24T00:00:00Z" })).toMatchObject({ label: "Suspended by Damdle", tone: "error" });
  });

  it("says how long is left", () => {
    const now = new Date("2026-11-24T12:00:00Z");
    expect(timeLeft("2026-11-24T11:00:00Z", now)).toBe("expired");
    expect(timeLeft("2026-11-24T12:30:00Z", now)).toBe("soon");
    expect(timeLeft("2026-11-24T17:00:00Z", now)).toBe("in 5 hours");
    expect(timeLeft("2026-11-28T12:00:00Z", now)).toBe("in 4 days");
  });

  it("labels every kind and falls back for an unknown one", () => {
    expect(approvalKindLabel("raise_scopes")).toBe("More authority");
    expect(approvalKindLabel("nonsense")).toBe("Something else");
  });
});
