import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";

describe("security headers", () => {
  it("sets the standard hardening headers on every route", async () => {
    const rules = await nextConfig.headers!();
    const all = rules.find((r) => r.source === "/:path*")!;
    const get = (k: string) => all.headers.find((h) => h.key === k)?.value ?? "";
    expect(get("X-Frame-Options")).toBe("DENY");
    expect(get("X-Content-Type-Options")).toBe("nosniff");
    expect(get("Strict-Transport-Security")).toContain("max-age=");
    expect(get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(get("Permissions-Policy")).toContain("camera=()");
  });
  it("keeps private pages and the API out of search results", async () => {
    const rules = await nextConfig.headers!();
    const sources = rules.filter((r) => r.headers.some((h) => h.key === "X-Robots-Tag")).map((r) => r.source);
    expect(sources).toEqual(expect.arrayContaining(["/my-build/:path*", "/moderation/:path*", "/api/:path*"]));
  });
  it("keeps Server Actions same-origin only with a small body limit", () => {
    const sa = nextConfig.experimental?.serverActions;
    expect(sa?.allowedOrigins ?? []).toEqual([]);
    expect(sa?.bodySizeLimit).toBe("1mb");
  });
  it("does not advertise the framework", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
