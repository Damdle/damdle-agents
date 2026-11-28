import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** claim_email_slot: server-only throttle so a busy thread sends one email, not one per message. */
const A = uid(131);
const B = uid(132);

let db: PGlite;
let as: Awaited<ReturnType<typeof createTestDb>>["as"];

async function claim(user: string, key: string, minutes = 30) {
  await db.exec("set role service_role");
  try {
    const { rows } = await db.query<{ claim_email_slot: boolean }>("select public.claim_email_slot($1, $2, $3)", [user, key, minutes]);
    return rows[0].claim_email_slot;
  } finally {
    await db.exec("reset role");
  }
}

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [A]: "Ada", [B]: "Ben" });
});

afterAll(async () => {
  await db.close();
});

describe("claim_email_slot", () => {
  it("allows the first email and holds back repeats about the same thing", async () => {
    expect(await claim(A, "message:c1")).toBe(true);
    expect(await claim(A, "message:c1")).toBe(false);
  });

  it("is independent per person and per thing", async () => {
    expect(await claim(B, "message:c1")).toBe(true);
    expect(await claim(A, "message:c2")).toBe(true);
  });

  it("allows another email once the window has passed", async () => {
    await db.exec(`update public.email_throttle set sent_at = now() - interval '2 hours' where user_id = '${A}' and key = 'message:c1'`);
    expect(await claim(A, "message:c1")).toBe(true);
  });

  it("is not callable or readable by signed-in builders", async () => {
    await expect(as(A, "select public.claim_email_slot($1, 'x', 5)", [A])).rejects.toThrow();
    expect(await as(A, "select * from public.email_throttle")).toEqual([]);
  });

  it("defaults the instant-email setting to on", async () => {
    const rows = await as<{ email_instant: boolean }>(A, "select email_instant from public.profiles where id = $1", [A]);
    expect(rows[0].email_instant).toBe(true);
  });
});
