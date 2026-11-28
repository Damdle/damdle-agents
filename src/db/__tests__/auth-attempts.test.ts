import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

const A = uid(141);

/** claim_auth_attempt: server-only counter behind the sign-in, sign-up and password-reset limits. */
let db: PGlite;
let as: Awaited<ReturnType<typeof createTestDb>>["as"];

async function claim(key: string, limit: number, windowSeconds: number) {
  await db.exec("set role service_role");
  try {
    const { rows } = await db.query<{ claim_auth_attempt: boolean }>("select public.claim_auth_attempt($1, $2, $3)", [key, limit, windowSeconds]);
    return rows[0].claim_auth_attempt;
  } finally {
    await db.exec("reset role");
  }
}

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [A]: "Ada" });
});

afterAll(async () => {
  await db.close();
});

describe("claim_auth_attempt", () => {
  it("allows attempts up to the limit, then refuses", async () => {
    expect(await claim("signin:a", 3, 600)).toBe(true);
    expect(await claim("signin:a", 3, 600)).toBe(true);
    expect(await claim("signin:a", 3, 600)).toBe(true);
    expect(await claim("signin:a", 3, 600)).toBe(false);
    expect(await claim("signin:a", 3, 600)).toBe(false);
  });

  it("counts each key on its own", async () => {
    expect(await claim("signin:b", 1, 600)).toBe(true);
    expect(await claim("signin:c", 1, 600)).toBe(true);
    expect(await claim("signin:b", 1, 600)).toBe(false);
  });

  it("starts a fresh window once the old one has passed", async () => {
    expect(await claim("signin:d", 1, 600)).toBe(true);
    expect(await claim("signin:d", 1, 600)).toBe(false);
    await db.exec("update public.auth_attempts set window_start = now() - interval '11 minutes' where key = 'signin:d'");
    expect(await claim("signin:d", 1, 600)).toBe(true);
  });

  it("is not reachable by signed-in people, and its table shows them nothing", async () => {
    await expect(as(A, "select public.claim_auth_attempt('x', 5, 60)")).rejects.toThrow();
    expect(await as(A, "select * from public.auth_attempts")).toEqual([]);
  });
});
