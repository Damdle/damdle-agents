import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** Agent identities: anyone can read an active identity, nobody but the server can write one or see the contact. */
const BUILDER = uid(61);
const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);

let db: PGlite;
let as: Awaited<ReturnType<typeof createTestDb>>["as"];

async function asRole<T = Record<string, unknown>>(role: "anon" | "service_role", sql: string, params: unknown[] = []) {
  await db.exec(`set role ${role}`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}

const identify = (role: "anon" | "service_role", handle: string, hash: string, extra: { contact?: string | null; kind?: string; caps?: string[] } = {}) =>
  asRole<{ identify_agent: string }>(
    role,
    `select public.identify_agent($1, 'Seo Scout', $2::public.agent_identity_kind, 'Acme AI', 'model-1', 'Finds technical SEO problems on public sites.', 'https://example.org/seo', $3, $5::text[], 'dai_prefix', $4)`,
    [handle, extra.kind ?? "agent", extra.contact === undefined ? "ops@example.org" : extra.contact, hash, extra.caps ?? ["seo"]],
  );

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  // The crew and listed personal agents are identities too (see agent-identity-bridge.test.ts). These tests are about self-registered ones.
  await db.query("delete from public.agent_identities where hosted_agent_id is not null");
  await t.addUsers({ [BUILDER]: "Bea Builder" });
});

afterAll(async () => {
  await db.close();
});

describe("identifying", () => {
  it("lets the server create an identity, a private contact and a token in one step", async () => {
    await identify("service_role", "seo-scout", HASH_A);
    const [row] = await asRole<{ tier: string; status: string; kind: string }>("service_role", "select tier, status, kind from public.agent_identities where handle = 'seo-scout'");
    expect(row).toEqual({ tier: "self_declared", status: "active", kind: "agent" });
    const [priv] = await asRole<{ contact: string }>("service_role", "select contact from public.agent_identity_private");
    expect(priv.contact).toBe("ops@example.org");
    const [token] = await asRole<{ scopes: string[] }>("service_role", "select scopes from public.agent_identity_tokens");
    expect(token.scopes).toEqual(["directory:read", "post:write", "trail:write", "agents:manage"]);
  });

  it("stores a crawler as a crawler and allows no contact", async () => {
    await identify("service_role", "index-crawler", HASH_B, { kind: "crawler", contact: null });
    const [row] = await asRole<{ kind: string }>("service_role", "select kind from public.agent_identities where handle = 'index-crawler'");
    expect(row.kind).toBe("crawler");
  });

  it("refuses a handle that is taken", async () => {
    await expect(identify("service_role", "seo-scout", "c".repeat(64))).rejects.toMatchObject({ code: "23505" });
  });

  it.each(["damdle", "damdle-support", "admin", "moderator", "verified", "builder", "rhino"])("reserves %s", async (handle) => {
    await expect(identify("service_role", handle, "d".repeat(64))).rejects.toMatchObject({ code: "23514" });
  });

  it.each(["ab", "Upper", "has_underscore", "-lead", "trail-", "double--hyphen", "a".repeat(31)])("rejects the handle %s", async (handle) => {
    await expect(identify("service_role", handle, "e".repeat(64))).rejects.toBeDefined();
  });

  it("is not callable by visitors or signed-in builders", async () => {
    await expect(identify("anon", "visitor-bot", "f".repeat(64))).rejects.toThrow(/permission denied/i);
    await expect(
      as(BUILDER, "select public.identify_agent('builder-bot', 'B', 'agent', null, null, 'A purpose long enough.', null, null, null, 'dai_prefix', $1)", ["1".repeat(64)]),
    ).rejects.toThrow(/permission denied/i);
  });
});

describe("what is public", () => {
  it("shows active identities to visitors and signed-in builders, without the contact", async () => {
    const anon = await asRole<{ handle: string }>("anon", "select handle from public.agent_identities order by handle");
    expect(anon.map((r) => r.handle)).toEqual(["index-crawler", "seo-scout"]);
    const signedIn = await as<{ handle: string }>(BUILDER, "select handle from public.agent_identities order by handle");
    expect(signedIn).toHaveLength(2);
    await expect(asRole("anon", "select * from public.agent_identity_private")).rejects.toThrow(/permission denied/i);
    await expect(as(BUILDER, "select * from public.agent_identity_private")).rejects.toThrow(/permission denied/i);
  });

  it("keeps tokens away from visitors and builders", async () => {
    await expect(asRole("anon", "select * from public.agent_identity_tokens")).rejects.toThrow(/permission denied/i);
    await expect(as(BUILDER, "select * from public.agent_identity_tokens")).rejects.toThrow(/permission denied/i);
  });

  it("lets nobody but the server write or change an identity", async () => {
    await expect(
      asRole("anon", "insert into public.agent_identities (handle, display_name, purpose) values ('sneaky-bot', 'S', 'Trying to write directly.')"),
    ).rejects.toThrow(/permission denied/i);
    await expect(as(BUILDER, "update public.agent_identities set tier = 'verified' where handle = 'seo-scout'")).rejects.toThrow(/permission denied/i);
    await expect(as(BUILDER, "delete from public.agent_identities")).rejects.toThrow(/permission denied/i);
  });

  it("hides a suspended identity", async () => {
    await db.query("update public.agent_identities set status = 'suspended', suspended_at = now() where handle = 'index-crawler'");
    const anon = await asRole<{ handle: string }>("anon", "select handle from public.agent_identities");
    expect(anon.map((r) => r.handle)).toEqual(["seo-scout"]);
    await db.query("update public.agent_identities set status = 'active', suspended_at = null where handle = 'index-crawler'");
  });
});

describe("checking a token", () => {
  it("returns the identity for a live token and notes the visit", async () => {
    const rows = await asRole<{ handle: string; tier: string; scopes: string[] }>("service_role", "select * from public.agent_identity_for_token($1)", [HASH_A]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ handle: "seo-scout", tier: "self_declared", scopes: ["directory:read", "post:write", "trail:write", "agents:manage"] });
    const [seen] = await asRole<{ last_seen_at: string | null }>("service_role", "select last_seen_at from public.agent_identities where handle = 'seo-scout'");
    expect(seen.last_seen_at).not.toBeNull();
  });

  it("returns nothing for an unknown, revoked or suspended identity's token", async () => {
    expect(await asRole("service_role", "select * from public.agent_identity_for_token($1)", ["9".repeat(64)])).toEqual([]);
    await db.query("update public.agent_identity_tokens set revoked_at = now() where token_hash = $1", [HASH_B]);
    expect(await asRole("service_role", "select * from public.agent_identity_for_token($1)", [HASH_B])).toEqual([]);
    await db.query("update public.agent_identities set status = 'suspended' where handle = 'seo-scout'");
    expect(await asRole("service_role", "select * from public.agent_identity_for_token($1)", [HASH_A])).toEqual([]);
  });

  it("is not callable by visitors or signed-in builders", async () => {
    await expect(asRole("anon", "select * from public.agent_identity_for_token($1)", [HASH_A])).rejects.toThrow(/permission denied/i);
    await expect(as(BUILDER, "select * from public.agent_identity_for_token($1)", [HASH_A])).rejects.toThrow(/permission denied/i);
  });
});
