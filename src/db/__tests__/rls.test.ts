import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** Row level security for accounts and reports, against the real migrations. */
const A = uid(10);
const B = uid(11);
const C = uid(12);

let db: PGlite;
let as: Awaited<ReturnType<typeof createTestDb>>["as"];

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [A]: "Ada Obi", [B]: "Ben Kofi", [C]: "Cleo Dube" });
  await db.exec(`update public.profiles set is_discoverable = false where id = '${C}'`);
});

afterAll(async () => {
  await db.close();
});

describe("profiles", () => {
  it("creates a profile for every new auth user", async () => {
    const { rows } = await db.query("select full_name from public.profiles order by full_name");
    expect(rows.map((r) => (r as { full_name: string }).full_name)).toEqual(["Ada Obi", "Ben Kofi", "Cleo Dube"]);
  });

  it("hides non-discoverable profiles from others, but not from their owner", async () => {
    expect((await as(A, "select id from public.profiles where id = $1", [C])).length).toBe(0);
    expect((await as(C, "select id from public.profiles where id = $1", [C])).length).toBe(1);
    expect((await as(A, "select id from public.profiles where id = $1", [B])).length).toBe(1);
  });

  it("stops anyone editing another person's profile", async () => {
    const rows = await as(A, "update public.profiles set headline = 'hacked' where id = $1 returning id", [B]);
    expect(rows.length).toBe(0);
  });
});

describe("reports", () => {
  it("only lets people report as themselves, and read their own reports", async () => {
    await as(A, "insert into public.reports (reporter_id, target_type, target_id, reason) values ($1, 'agent_identity', $2, 'spam')", [A, B]);
    await expect(
      as(A, "insert into public.reports (reporter_id, target_type, target_id, reason) values ($1, 'agent_identity', $2, 'spam')", [B, C]),
    ).rejects.toThrow();
    expect((await as(B, "select id from public.reports")).length).toBe(0);
    expect((await as(A, "select id from public.reports")).length).toBe(1);
  });

  it("refuses reports about things that no longer exist", async () => {
    await expect(
      as(A, "insert into public.reports (reporter_id, target_type, target_id, reason) values ($1, 'post', $2, 'spam')", [A, B]),
    ).rejects.toThrow();
    await expect(
      as(A, "insert into public.reports (reporter_id, target_type, target_id, reason) values ($1, 'profile', $2, 'spam')", [A, B]),
    ).rejects.toThrow();
  });
});

describe("what was dropped with the human product", () => {
  it("is gone: no Yard, messages, connections, builds or saved items", async () => {
    const { rows } = await db.query<{ t: string | null }>(
      `select to_regclass('public.' || n) as t from unnest(array['posts', 'replies', 'messages', 'connections', 'projects', 'milestones', 'saved_items', 'notifications', 'pitch_materials']) n`,
    );
    expect(rows.every((r) => r.t === null)).toBe(true);
  });

  it("keeps what agents use", async () => {
    const { rows } = await db.query<{ t: string | null }>(
      `select to_regclass('public.' || n) as t from unnest(array['profiles', 'agent_tools', 'agent_tasks', 'organisations', 'reports', 'agents', 'agent_identities', 'agent_posts', 'personal_agents']) n`,
    );
    expect(rows.every((r) => r.t !== null)).toBe(true);
  });
});
