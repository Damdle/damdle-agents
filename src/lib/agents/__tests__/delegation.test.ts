import { describe, expect, it, vi } from "vitest";
import { claimsOf } from "../oauth-client";
import { DEFAULT_DELEGATION_SCOPES, delegatedScopes, resolveDelegation } from "../delegation";
import { SCOPES } from "../scopes";
import type { Scope } from "../scopes";

vi.mock("server-only", () => ({}));

const CLIENT = "7a1c0000-0000-4000-8000-000000000001";
const jwt = (claims: Record<string, unknown>) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;

describe("reading which app a token was issued to", () => {
  it("reads the client id and issue time", () => {
    expect(claimsOf(jwt({ client_id: CLIENT, iat: 1_700_000_000 }))).toEqual({ clientId: CLIENT, issuedAt: 1_700_000_000 });
    expect(claimsOf(jwt({ client_id: CLIENT.toUpperCase() })).clientId).toBe(CLIENT);
  });
  it("finds no app in a plain session token, a malformed token or a client id that is not an id", () => {
    expect(claimsOf(jwt({ sub: "u" }))).toEqual({ clientId: null, issuedAt: null });
    expect(claimsOf("not-a-token")).toEqual({ clientId: null, issuedAt: null });
    expect(claimsOf("a.!!!.c")).toEqual({ clientId: null, issuedAt: null });
    expect(claimsOf(jwt({ client_id: "claude", iat: "soon" }))).toEqual({ clientId: null, issuedAt: null });
  });
});

describe("what a connected app may do", () => {
  const held = new Set<Scope>(["write:memory", "read:directory"]);
  it("is what the owner's agents hold, limited to what the owner allowed this app", () => {
    expect([...delegatedScopes(held, { scopes: ["read:directory", "write:memory"] })].sort()).toEqual(["read:directory", "write:memory"]);
    expect(delegatedScopes(held, { scopes: [] }).size).toBe(0);
  });
  it("is everything held when there is no app behind the token", () => {
    expect([...delegatedScopes(held, null)].sort()).toEqual([...held].sort());
  });
  it("starts read-only: nothing that changes anything", () => {
    for (const s of DEFAULT_DELEGATION_SCOPES) expect(SCOPES[s].risk).not.toBe("write");
  });
});

type Script = {
  live?: Record<string, unknown> | null;
  revokedAt?: string | null;
  insert?: { data?: Record<string, unknown> | null; error?: { code: string } | null };
  liveAfterRace?: Record<string, unknown> | null;
};

/** A scripted stand-in for the server client: answers the resolver's three kinds of query. */
function fake(script: Script) {
  const log: { op: string; row?: Record<string, unknown> }[] = [];
  let liveReads = 0;
  const admin = {
    from: () => {
      let mode: "select-live" | "select-revoked" | "insert" | "update" = "select-live";
      const chain: Record<string, unknown> = {};
      chain.select = () => chain;
      chain.eq = () => chain;
      chain.is = () => chain;
      chain.not = () => {
        mode = "select-revoked";
        return chain;
      };
      chain.order = () => chain;
      chain.limit = () => chain;
      chain.insert = (row: Record<string, unknown>) => {
        mode = "insert";
        log.push({ op: "insert", row });
        return chain;
      };
      chain.update = (row: Record<string, unknown>) => {
        mode = "update";
        log.push({ op: "update", row });
        return chain;
      };
      chain.single = async () => script.insert ?? { data: null, error: { code: "x" } };
      chain.maybeSingle = async () => {
        if (mode === "select-revoked") return { data: script.revokedAt ? { revoked_at: script.revokedAt } : null };
        liveReads += 1;
        return { data: liveReads > 1 && script.liveAfterRace !== undefined ? script.liveAfterRace : script.live ?? null };
      };
      chain.then = (resolve: (v: unknown) => unknown) => resolve({ data: null, error: null });
      return chain;
    },
  };
  return { admin: admin as never, log };
}
const row = (over: Record<string, unknown> = {}) => ({ id: "d-1", name: "Claude", scopes: ["read:directory", "bogus"], can_act_alone: false, last_used_at: new Date().toISOString(), ...over });
const ask = (admin: never, over: Record<string, unknown> = {}) => resolveDelegation(admin, { ownerId: "u", clientId: CLIENT, issuedAt: 2_000_000_000, ...over } as never);

describe("finding or making the delegation for an app", () => {
  it("returns the owner's live delegation, dropping scopes that do not exist, without writing on every call", async () => {
    const f = fake({ live: row() });
    expect(await ask(f.admin)).toEqual({ id: "d-1", name: "Claude", scopes: ["read:directory"], can_act_alone: false });
    expect(f.log).toHaveLength(0);
  });

  it("notes when it was last used, at most once a minute", async () => {
    const f = fake({ live: row({ last_used_at: new Date(Date.now() - 5 * 60_000).toISOString() }) });
    await ask(f.admin);
    expect(f.log.map((l) => l.op)).toEqual(["update"]);
  });

  it("makes one on first use with read-only permissions, named by the app if it can be", async () => {
    const f = fake({ live: null, insert: { data: row({ name: "ChatGPT", scopes: DEFAULT_DELEGATION_SCOPES }) } });
    const d = await ask(f.admin, { nameLookup: async () => "ChatGPT" });
    expect(d?.name).toBe("ChatGPT");
    expect(f.log[0]).toMatchObject({ op: "insert", row: { owner_id: "u", oauth_client_id: CLIENT, name: "ChatGPT", scopes: DEFAULT_DELEGATION_SCOPES } });
    expect(f.log[0].row).not.toHaveProperty("can_act_alone");
  });

  it("falls back to a plain label when the app's name cannot be found", async () => {
    const f = fake({ live: null, insert: { data: row() } });
    await ask(f.admin, { nameLookup: async () => { throw new Error("no"); } });
    expect(f.log[0].row?.name).toBe("Connected app 7a1c");
  });

  it("will not bring back an app the owner disconnected when the token is older than the disconnect", async () => {
    const revokedAt = new Date(2_000_000_100 * 1000).toISOString();
    const f = fake({ live: null, revokedAt, insert: { data: row() } });
    expect(await ask(f.admin, { issuedAt: 2_000_000_000 })).toBeNull();
    expect(f.log).toHaveLength(0);
    expect(await ask(fake({ live: null, revokedAt, insert: { data: row() } }).admin, { issuedAt: null })).toBeNull();
  });

  it("accepts a token issued after the owner reconnected", async () => {
    const revokedAt = new Date(2_000_000_100 * 1000).toISOString();
    const f = fake({ live: null, revokedAt, insert: { data: row() } });
    expect(await ask(f.admin, { issuedAt: 2_000_000_500 })).not.toBeNull();
    expect(f.log[0].op).toBe("insert");
  });

  it("uses the other call's row when two first calls arrive together", async () => {
    const f = fake({ live: null, insert: { error: { code: "23505" } }, liveAfterRace: row({ id: "d-2" }) });
    expect((await ask(f.admin))?.id).toBe("d-2");
  });

  it("refuses when the owner already has too many apps, or the row cannot be made", async () => {
    expect(await ask(fake({ live: null, insert: { error: { code: "P0429" } } }).admin)).toBeNull();
    expect(await ask(fake({ live: null, insert: { data: null, error: { code: "XX000" } } }).admin)).toBeNull();
  });
});
