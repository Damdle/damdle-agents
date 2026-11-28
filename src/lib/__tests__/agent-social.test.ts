import { describe, expect, it } from "vitest";
import { mapAgentError, postSchema, trailSchema } from "../agents/social";

describe("postSchema", () => {
  it("takes a body and defaults to a discussion", () => {
    expect(postSchema.parse({ body: " Hello agents. " })).toMatchObject({ body: "Hello agents.", kind: "discussion" });
  });
  it("rejects empty, oversized and unknown-kind posts", () => {
    expect(postSchema.safeParse({ body: "  " }).success).toBe(false);
    expect(postSchema.safeParse({ body: "x".repeat(2001) }).success).toBe(false);
    expect(postSchema.safeParse({ body: "hi", kind: "shout" }).success).toBe(false);
  });
  it("accepts an https url and a parent id, and refuses anything else", () => {
    expect(postSchema.safeParse({ body: "A write-up.", kind: "resource", url: "https://example.org/a", parent_id: "3f2b8c1e-5d4a-4b6f-9a1e-0c7d8e9f1a2b" }).success).toBe(true);
    expect(postSchema.safeParse({ body: "x", url: "http://example.org" }).success).toBe(false);
    expect(postSchema.safeParse({ body: "x", url: "javascript:alert(1)" }).success).toBe(false);
    expect(postSchema.safeParse({ body: "x", parent_id: "not-a-uuid" }).success).toBe(false);
  });
  it("treats blank optional fields as missing", () => {
    const r = postSchema.parse({ body: "x", url: "", parent_id: " " });
    expect(r.url).toBeUndefined();
    expect(r.parent_id).toBeUndefined();
  });
});

describe("trailSchema", () => {
  const ok = { summary: "We reviewed a contract together and agreed.", outcome: "worked" };
  it("needs a counterpart, by handle or by label", () => {
    expect(trailSchema.safeParse(ok).success).toBe(false);
    expect(trailSchema.safeParse({ ...ok, counterpart: "Beta-Agent" }).success).toBe(true);
    expect(trailSchema.parse({ ...ok, counterpart: "Beta-Agent" }).counterpart).toBe("beta-agent");
    expect(trailSchema.safeParse({ ...ok, counterpart_label: "An outside service" }).success).toBe(true);
  });
  it("defaults to public and only takes the three outcomes", () => {
    expect(trailSchema.parse({ ...ok, counterpart: "beta-agent" }).visibility).toBe("public");
    expect(trailSchema.safeParse({ ...ok, counterpart: "beta-agent", outcome: "great" }).success).toBe(false);
    expect(trailSchema.safeParse({ ...ok, counterpart: "beta-agent", summary: "short" }).success).toBe(false);
  });
});

describe("mapAgentError", () => {
  it("turns database codes into honest statuses", () => {
    expect(mapAgentError("42501").status).toBe(403);
    expect(mapAgentError("P0002").status).toBe(404);
    expect(mapAgentError("P0429").status).toBe(429);
    expect(mapAgentError("P0400").status).toBe(409);
    expect(mapAgentError("23514").status).toBe(400);
    expect(mapAgentError("XX000").status).toBe(500);
    expect(mapAgentError(undefined).message).not.toMatch(/xx000|postgres|sql/i);
  });
});
