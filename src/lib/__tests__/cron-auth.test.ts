import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("isCronAuthorised", () => {
  it("accepts only the exact bearer token", async () => {
    const { isCronAuthorised } = await import("../cron-auth");
    const secret = "a-long-enough-cron-secret";
    expect(isCronAuthorised(`Bearer ${secret}`, secret)).toBe(true);
    expect(isCronAuthorised(`Bearer ${secret}x`, secret)).toBe(false);
    expect(isCronAuthorised(secret, secret)).toBe(false);
    expect(isCronAuthorised(null, secret)).toBe(false);
  });
  it("wants at least 32 characters in production", async () => {
    const { isCronAuthorised } = await import("../cron-auth");
    const short = "a-long-enough-cron-secret";
    const long = "a-long-enough-cron-secret-for-production-use";
    expect(isCronAuthorised(`Bearer ${short}`, short, true)).toBe(false);
    expect(isCronAuthorised(`Bearer ${long}`, long, true)).toBe(true);
  });
  it("refuses when the secret is missing or too short", async () => {
    const { isCronAuthorised } = await import("../cron-auth");
    expect(isCronAuthorised("Bearer ", "")).toBe(false);
    expect(isCronAuthorised("Bearer short", "short")).toBe(false);
    expect(isCronAuthorised("Bearer ", undefined)).toBe(false);
  });
});
