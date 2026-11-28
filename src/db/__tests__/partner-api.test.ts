import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** API keys, webhooks and the server-only helpers behind them. */
const ADMIN = uid(241);
const OTHER = uid(242);
const hash = (c: string) => c.repeat(64).slice(0, 64);

let db: PGlite;
let as: Awaited<ReturnType<typeof createTestDb>>["as"];
let org: string;
let keyId: string;

async function asService<T>(sql: string, params: unknown[] = []) {
  await db.exec("set role service_role");
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [ADMIN]: "Ada", [OTHER]: "Oth" });
  [{ id: org }] = await as<{ id: string }>(ADMIN, "insert into public.organisations (slug, name, kind, created_by) values ('hub', 'Hub', 'coworking', $1) returning id", [ADMIN]);
});

afterAll(async () => {
  await db.close();
});

describe("api keys", () => {
  it("are created by an organisation's admins and visible only to them", async () => {
    [{ id: keyId }] = await as<{ id: string }>(
      ADMIN,
      "insert into public.api_keys (organisation_id, name, prefix, key_hash, created_by) values ($1, 'CI', 'dmk_abcdef', $2, $3) returning id",
      [org, hash("a"), ADMIN],
    );
    expect(await as(ADMIN, "select 1 from public.api_keys")).toHaveLength(1);
    expect(await as(OTHER, "select 1 from public.api_keys")).toEqual([]);
    await expect(
      as(OTHER, "insert into public.api_keys (organisation_id, name, prefix, key_hash, created_by) values ($1, 'x', 'dmk_zzzzzz', $2, $3)", [org, hash("b"), OTHER]),
    ).rejects.toThrow();
  });

  it("can only be revoked, never edited", async () => {
    await expect(as(ADMIN, "update public.api_keys set name = 'New name' where id = $1", [keyId])).rejects.toThrow(/only be revoked/);
    await expect(as(ADMIN, "update public.api_keys set key_hash = $2 where id = $1", [keyId, hash("c")])).rejects.toThrow();
    await as(ADMIN, "update public.api_keys set revoked_at = now() where id = $1", [keyId]);
    await expect(as(ADMIN, "update public.api_keys set revoked_at = null where id = $1", [keyId])).rejects.toThrow();
  });

  it("allows at most five active keys", async () => {
    for (let i = 0; i < 5; i++) {
      await as(ADMIN, "insert into public.api_keys (organisation_id, name, prefix, key_hash, created_by) values ($1, $2, 'dmk_active', $3, $4)", [org, `k${i}`, hash(String(i + 1)), ADMIN]);
    }
    await expect(
      as(ADMIN, "insert into public.api_keys (organisation_id, name, prefix, key_hash, created_by) values ($1, 'sixth', 'dmk_active', $2, $3)", [org, hash("9"), ADMIN]),
    ).rejects.toThrow(/up to 5/);
  });

  it("is looked up by hash only for the server, and not once revoked", async () => {
    expect(await asService("select * from public.api_key_lookup($1)", [hash("1")])).toHaveLength(1);
    expect(await asService("select * from public.api_key_lookup($1)", [hash("a")])).toEqual([]);
    await expect(as(ADMIN, "select * from public.api_key_lookup($1)", [hash("1")])).rejects.toThrow();
    const used = await db.query<{ last_used_at: string | null }>("select last_used_at from public.api_keys where key_hash = $1", [hash("1")]);
    expect(used.rows[0].last_used_at).not.toBeNull();
  });

  it("is rate limited per minute", async () => {
    const [{ id }] = await db.query<{ id: string }>("select id from public.api_keys where key_hash = $1", [hash("2")]).then((r) => r.rows);
    const results: boolean[] = [];
    for (let i = 0; i < 4; i++) results.push((await asService<{ api_hit: boolean }>("select public.api_hit($1, 3)", [id]))[0].api_hit);
    expect(results).toEqual([true, true, true, false]);
  });
});

describe("webhooks", () => {
  let hook: string;
  it("are managed by the organisation's admins and need https", async () => {
    [{ id: hook }] = await as<{ id: string }>(ADMIN, "insert into public.webhooks (organisation_id, url, secret, created_by) values ($1, 'https://example.com/h', 'whsec_0123456789abcdef', $2) returning id", [org, ADMIN]);
    await expect(as(ADMIN, "insert into public.webhooks (organisation_id, url, secret, created_by) values ($1, 'http://example.com/h', 'whsec_0123456789abcdef', $2)", [org, ADMIN])).rejects.toThrow();
    expect(await as(OTHER, "select 1 from public.webhooks")).toEqual([]);
    await expect(as(OTHER, "delete from public.webhooks where id = $1", [hook])).resolves.toEqual([]);
    expect(await as(ADMIN, "select 1 from public.webhooks")).toHaveLength(1);
  });

  it("can be switched on and off but not rewritten", async () => {
    await as(ADMIN, "update public.webhooks set active = false where id = $1", [hook]);
    await expect(as(ADMIN, "update public.webhooks set url = 'https://evil.example.com' where id = $1", [hook])).rejects.toThrow(/on or off/);
    await expect(as(ADMIN, "update public.webhooks set failure_count = 3 where id = $1", [hook])).rejects.toThrow();
    await as(ADMIN, "update public.webhooks set active = true where id = $1", [hook]);
  });

  it("switch themselves off after five failures in a row, and recover on success", async () => {
    for (let i = 0; i < 4; i++) await asService("select public.webhook_result($1, 500)", [hook]);
    expect((await db.query<{ active: boolean }>("select active from public.webhooks where id = $1", [hook])).rows[0].active).toBe(true);
    await asService("select public.webhook_result($1, 0)", [hook]);
    expect((await db.query<{ active: boolean; failure_count: number }>("select active, failure_count from public.webhooks where id = $1", [hook])).rows[0]).toEqual({ active: false, failure_count: 5 });
    await db.exec(`update public.webhooks set active = true where id = '${hook}'`);
    await asService("select public.webhook_result($1, 204)", [hook]);
    expect((await db.query<{ failure_count: number }>("select failure_count from public.webhooks where id = $1", [hook])).rows[0].failure_count).toBe(0);
  });

  it("allows at most three per organisation", async () => {
    for (let i = 0; i < 2; i++) await as(ADMIN, "insert into public.webhooks (organisation_id, url, secret, created_by) values ($1, $2, 'whsec_0123456789abcdef', $3)", [org, `https://example.com/${i}`, ADMIN]);
    await expect(as(ADMIN, "insert into public.webhooks (organisation_id, url, secret, created_by) values ($1, 'https://example.com/4', 'whsec_0123456789abcdef', $2)", [org, ADMIN])).rejects.toThrow(/up to 3/);
  });
});
