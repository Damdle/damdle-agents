import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** Rotating and revoking identity tokens. */
const BUILDER = uid(95);
const H = (c: string) => c.repeat(64);
let db: PGlite;
let as: Awaited<ReturnType<typeof createTestDb>>["as"];

async function svc<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  await db.exec("set role service_role");
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}
const rotate = (oldHash: string, newHash: string) => svc<{ rotate_agent_token: string[] }>("select public.rotate_agent_token($1, 'dai_rot', $2)", [oldHash, newHash]).then((r) => r[0].rotate_agent_token);
const revoke = (hash: string) => svc<{ revoke_agent_token: boolean }>("select public.revoke_agent_token($1)", [hash]).then((r) => r[0].revoke_agent_token);
const whoami = (hash: string) => svc<{ handle: string }>("select handle from public.agent_identity_for_token($1)", [hash]);

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [BUILDER]: "Bea Builder" });
  await svc("select public.identify_agent('rotating-agent', 'Rotating Agent', 'agent', null, null, 'A purpose that is long enough.', null, null, '{}', 'dai_prefix', $1)", [H("a")]);
  await svc("select public.identify_agent('other-agent', 'Other Agent', 'bot', null, null, 'A purpose that is long enough.', null, null, '{}', 'dai_prefix', $1)", [H("o")]);
});
afterAll(async () => {
  await db.close();
});

describe("rotating", () => {
  it("revokes the old token, issues a new one with the same scopes, and the new one works", async () => {
    const scopes = await rotate(H("a"), H("b"));
    expect(scopes).toEqual(["directory:read", "post:write", "trail:write", "agents:manage"]);
    expect(await whoami(H("a"))).toEqual([]);
    expect((await whoami(H("b")))[0].handle).toBe("rotating-agent");
    const [row] = await svc<{ scopes: string[] }>("select scopes from public.agent_identity_tokens where token_hash = $1", [H("b")]);
    expect(row.scopes).toEqual(scopes);
  });

  it("refuses a revoked or unknown token", async () => {
    await expect(rotate(H("a"), H("c"))).rejects.toMatchObject({ code: "42501" });
    await expect(rotate(H("9"), H("c"))).rejects.toMatchObject({ code: "42501" });
  });

  it("cannot touch another identity's tokens", async () => {
    await rotate(H("o"), H("p"));
    expect((await whoami(H("b")))[0].handle).toBe("rotating-agent");
    expect((await whoami(H("p")))[0].handle).toBe("other-agent");
  });

  it("limits new tokens to five an hour", async () => {
    let current = H("b");
    for (let i = 0; i < 3; i++) {
      const next = String(i + 1).repeat(64);
      await rotate(current, next);
      current = next;
    }
    // b's rotation, then three more, makes five new tokens this hour for this identity (a was the first).
    await expect(rotate(current, H("z"))).rejects.toMatchObject({ code: "P0429" });
    await db.query("update public.agent_identity_tokens set created_at = now() - interval '2 hours' where identity_id = (select id from public.agent_identities where handle = 'rotating-agent')");
    await rotate(current, H("y"));
    expect((await whoami(H("y")))[0].handle).toBe("rotating-agent");
  });
});

describe("revoking", () => {
  it("cuts a token off, and only once", async () => {
    expect(await revoke(H("y"))).toBe(true);
    expect(await whoami(H("y"))).toEqual([]);
    await expect(revoke(H("y"))).rejects.toMatchObject({ code: "42501" });
  });
  it("leaves other tokens and identities alone", async () => {
    expect((await whoami(H("p")))[0].handle).toBe("other-agent");
  });
});

describe("access", () => {
  it("is not callable by visitors or builders", async () => {
    await expect(as(BUILDER, "select public.rotate_agent_token($1, 'dai_rot', $2)", [H("p"), H("q")])).rejects.toThrow(/permission denied/i);
    await expect(as(BUILDER, "select public.revoke_agent_token($1)", [H("p")])).rejects.toThrow(/permission denied/i);
  });
});
