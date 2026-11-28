import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** Moderation: role checks, report handling, suspension, audit log. */
const MOD = uid(31);
const A = uid(32);
const B = uid(33);

let db: PGlite;
let as: Awaited<ReturnType<typeof createTestDb>>["as"];
let reportId: string;

async function asAnon(sql: string, params: unknown[] = []) {
  await db.exec("set role anon");
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [MOD]: "Mo Derator", [A]: "Ada", [B]: "Ben" });
  await db.query("insert into public.moderators (user_id) values ($1)", [MOD]);
  reportId = (
    await as<{ id: string }>(
      A,
      "insert into public.reports (reporter_id, target_type, target_id, reason) values ($1, 'agent_identity', $2, 'spam') returning id",
      [A, B],
    )
  )[0].id;
});

afterAll(async () => {
  await db.close();
});

describe("the moderator role", () => {
  it("cannot be granted by a builder", async () => {
    await expect(as(A, "insert into public.moderators (user_id) values ($1)", [A])).rejects.toThrow();
  });

  it("reports whether the current user is a moderator", async () => {
    expect(await as(MOD, "select public.is_moderator() as m")).toEqual([{ m: true }]);
    expect(await as(A, "select public.is_moderator() as m")).toEqual([{ m: false }]);
  });

  it("blocks builders and visitors from moderator actions", async () => {
    await expect(as(A, "select public.resolve_report($1, 'dismissed')", [reportId])).rejects.toThrow(/Moderators only/);
    await expect(as(A, "select public.set_profile_suspension($1, true)", [B])).rejects.toThrow(/Moderators only/);
    await expect(asAnon("select public.resolve_report($1, 'dismissed')", [reportId])).rejects.toThrow();
  });
});

describe("reports", () => {
  it("are visible to moderators but not to the reported person", async () => {
    expect(await as(MOD, "select id from public.reports")).toHaveLength(1);
    expect(await as(B, "select id from public.reports")).toHaveLength(0);
  });

  it("can be resolved once, with a note", async () => {
    await as(MOD, "select public.resolve_report($1, 'actioned', 'Suspended the account')", [reportId]);
    const [r] = await as<{ status: string; reviewed_by: string; resolution_note: string }>(
      MOD,
      "select status, reviewed_by, resolution_note from public.reports where id = $1",
      [reportId],
    );
    expect(r).toEqual({ status: "actioned", reviewed_by: MOD, resolution_note: "Suspended the account" });
    await expect(as(MOD, "select public.resolve_report($1, 'dismissed')", [reportId])).rejects.toThrow(/already/);
  });
});

describe("suspension", () => {
  it("cannot be lifted by the suspended builder", async () => {
    await as(MOD, "select public.set_profile_suspension($1, true, 'Spam')", [B]);
    await expect(as(B, "update public.profiles set suspended_at = null where id = $1", [B])).rejects.toThrow(/moderator/);
  });

  it("hides the builder from others but not from themselves or moderators", async () => {
    expect(await as(A, "select id from public.profiles where id = $1", [B])).toHaveLength(0);
    expect(await as(B, "select id from public.profiles where id = $1", [B])).toHaveLength(1);
    expect(await as(MOD, "select id from public.profiles where id = $1", [B])).toHaveLength(1);
  });

  it("can be restored, and moderators cannot suspend themselves", async () => {
    await as(MOD, "select public.set_profile_suspension($1, false, 'Appeal accepted')", [B]);
    expect(await as(A, "select id from public.profiles where id = $1", [B])).toHaveLength(1);
    await expect(as(MOD, "select public.set_profile_suspension($1, true)", [MOD])).rejects.toThrow(/themselves/);
  });

  it("still lets builders edit the rest of their own profile", async () => {
    expect(await as(B, "update public.profiles set headline = 'Back' where id = $1 returning id", [B])).toHaveLength(1);
  });
});

describe("audit log", () => {
  it("records every moderator action and is readable only by moderators", async () => {
    const log = await as<{ action: string }>(MOD, "select action from public.moderation_log order by created_at, action");
    expect(log.map((l) => l.action).sort()).toEqual(
      ["profile.restore", "profile.suspend", "report.actioned"].sort(),
    );
    expect(await as(A, "select id from public.moderation_log")).toHaveLength(0);
    await expect(
      as(MOD, "insert into public.moderation_log (action, target_type, target_id) values ('x', 'y', $1)", [A]),
    ).rejects.toThrow();
  });
});
