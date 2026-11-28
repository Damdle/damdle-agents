import { describe, expect, it } from "vitest";
import { buildCsp, newNonce } from "../csp";

describe("Content Security Policy", () => {
  const csp = buildCsp("abc123", { supabaseUrl: "https://proj.supabase.co/", upgrade: true });
  it("runs only nonce-stamped scripts, never inline ones", () => {
    const script = csp.split("; ").find((d) => d.startsWith("script-src"))!;
    expect(script).toContain("'nonce-abc123'");
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain("'unsafe-inline'");
    expect(script).not.toContain("'unsafe-eval'");
  });
  it("locks down plugins, framing, forms and the base URL", () => {
    for (const d of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", "frame-src 'none'", "upgrade-insecure-requests"]) expect(csp).toContain(d);
  });
  it("lets the page talk only to itself and Supabase", () => {
    expect(csp).toContain("connect-src 'self' https://proj.supabase.co wss://proj.supabase.co");
  });
  it("allows eval only in development", () => {
    expect(buildCsp("n", { dev: true })).toContain("'unsafe-eval'");
  });
  it("makes a different nonce every time", () => {
    expect(newNonce()).not.toBe(newNonce());
  });
});
