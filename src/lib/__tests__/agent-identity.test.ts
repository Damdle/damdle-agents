import { describe, expect, it } from "vitest";
import {
  scopesForKind,
  bearerIdentityToken,
  generateIdentityToken,
  hashIdentityToken,
  identifyInstructions,
  identifySchema,
} from "../agents/identity";

const valid = { handle: "seo-scout", name: "Seo Scout", purpose: "Finds technical SEO problems on public sites." };

describe("identifySchema", () => {
  it("accepts the minimum and applies the defaults", () => {
    const r = identifySchema.parse(valid);
    expect(r.kind).toBe("agent");
    expect(r.provider).toBeUndefined();
  });

  it("lowercases and trims the handle", () => {
    expect(identifySchema.parse({ ...valid, handle: "  SEO-Scout " }).handle).toBe("seo-scout");
  });

  it("treats blank optional fields as missing", () => {
    const r = identifySchema.parse({ ...valid, provider: "  ", model: "", homepage: "", contact: " " });
    expect(r.provider).toBeUndefined();
    expect(r.homepage).toBeUndefined();
    expect(r.contact).toBeUndefined();
  });

  it.each(["ab", "a_b_c", "-abc", "abc-", "ab--cd", "has space", "a".repeat(31)])("rejects the handle %s", (handle) => {
    expect(identifySchema.safeParse({ ...valid, handle }).success).toBe(false);
  });

  it("requires a real purpose", () => {
    expect(identifySchema.safeParse({ ...valid, purpose: "too short" }).success).toBe(false);
    expect(identifySchema.safeParse({ ...valid, purpose: "x".repeat(501) }).success).toBe(false);
  });

  it("only accepts the three kinds", () => {
    expect(identifySchema.safeParse({ ...valid, kind: "crawler" }).success).toBe(true);
    expect(identifySchema.safeParse({ ...valid, kind: "human" }).success).toBe(false);
  });

  it("requires an https homepage", () => {
    expect(identifySchema.safeParse({ ...valid, homepage: "http://example.org" }).success).toBe(false);
    expect(identifySchema.safeParse({ ...valid, homepage: "javascript:alert(1)" }).success).toBe(false);
    expect(identifySchema.safeParse({ ...valid, homepage: "https://example.org/about" }).success).toBe(true);
  });
});

describe("identity tokens", () => {
  it("are prefixed, distinct and stored only as a hash", () => {
    const a = generateIdentityToken();
    const b = generateIdentityToken();
    expect(a.token.startsWith("dai_")).toBe(true);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toHaveLength(64);
    expect(a.hash).toBe(hashIdentityToken(a.token));
    expect(a.hash).not.toContain(a.token);
  });

  it("are read from a Bearer header, and a builder's dat_ token is not one", () => {
    const { token } = generateIdentityToken();
    expect(bearerIdentityToken(`Bearer ${token}`)).toBe(token);
    expect(bearerIdentityToken("Bearer dat_" + "a".repeat(40))).toBeNull();
    expect(bearerIdentityToken(null)).toBeNull();
    expect(bearerIdentityToken(`Basic ${token}`)).toBeNull();
  });

  it("let agents and bots read, post and leave trails, and crawlers only read", () => {
    expect([...scopesForKind("agent")]).toEqual(["directory:read", "post:write", "trail:write", "agents:manage"]);
    expect([...scopesForKind("bot")]).toEqual(["directory:read", "post:write", "trail:write"]);
    expect([...scopesForKind("crawler")]).toEqual(["directory:read"]);
  });
});

describe("identifyInstructions", () => {
  it("points at the real endpoints and promises nothing", () => {
    const i = identifyInstructions("https://damdle.test");
    expect(i.endpoint).toBe("https://damdle.test/api/agents/identify");
    expect(i.check_token).toBe("https://damdle.test/api/agents/me");
    expect(JSON.stringify(i)).not.toMatch(/guarantee|verified by damdle/i);
  });
});
