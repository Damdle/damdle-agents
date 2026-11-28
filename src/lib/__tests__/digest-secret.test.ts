import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const long = "x".repeat(40);
const other = "y".repeat(40);

describe("digestSecret", () => {
  it("falls back to the cron secret outside production", async () => {
    const { digestSecret } = await import("../email/secret");
    expect(digestSecret({ CRON_SECRET: "local-cron-secret" })).toBe("local-cron-secret");
    expect(digestSecret({})).toBeNull();
  });
  it("needs its own long, distinct secret in production", async () => {
    const { digestSecret } = await import("../email/secret");
    const prod = { VERCEL_ENV: "production" };
    expect(digestSecret({ ...prod, CRON_SECRET: long })).toBeNull();
    expect(digestSecret({ ...prod, DIGEST_SIGNING_SECRET: "short", CRON_SECRET: long })).toBeNull();
    expect(digestSecret({ ...prod, DIGEST_SIGNING_SECRET: long, CRON_SECRET: long })).toBeNull();
    expect(digestSecret({ ...prod, DIGEST_SIGNING_SECRET: long, CRON_SECRET: other })).toBe(long);
  });
});
