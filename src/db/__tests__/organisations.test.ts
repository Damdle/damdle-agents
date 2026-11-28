import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** Organisations: public pages, admin-only edits, moderator-only verification, posting on behalf. */
const MOD = uid(151);
const ADMIN = uid(152);
const FRIEND = uid(153);
const STRANGER = uid(154);

let db: PGlite;
let as: Awaited<ReturnType<typeof createTestDb>>["as"];
let org: string;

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
  await t.addUsers({ [MOD]: "Mo", [ADMIN]: "Ada", [FRIEND]: "Ben", [STRANGER]: "Sam" });
  await db.query("insert into public.moderators (user_id) values ($1)", [MOD]);
});

afterAll(async () => {
  await db.close();
});

describe("organisations", () => {
  it("can be created by a builder, who becomes its admin, and are public", async () => {
    org = (
      await as<{ id: string }>(
        ADMIN,
        "insert into public.organisations (slug, name, kind, created_by) values ('lagos-hub', 'Lagos Startup Hub', 'coworking', $1) returning id",
        [ADMIN],
      )
    )[0].id;
    expect(await as(ADMIN, "select public.is_organisation_admin($1) as a", [org])).toEqual([{ a: true }]);
    expect(await asAnon("select name from public.organisations")).toEqual([{ name: "Lagos Startup Hub" }]);
  });

  it("cannot be created already verified, or as someone else", async () => {
    await expect(
      as(STRANGER, "insert into public.organisations (slug, name, kind, created_by, verified_at) values ('fake', 'Fake Fund', 'fund', $1, now())", [STRANGER]),
    ).rejects.toThrow();
    await expect(
      as(STRANGER, "insert into public.organisations (slug, name, kind, created_by) values ('spoof', 'Spoof', 'fund', $1)", [ADMIN]),
    ).rejects.toThrow();
    await expect(
      as(STRANGER, "insert into public.organisations (slug, name, kind, created_by) values ('Bad Slug', 'X Org', 'fund', $1)", [STRANGER]),
    ).rejects.toThrow();
  });

  it("are edited only by admins, who cannot verify themselves", async () => {
    expect(await as(STRANGER, "update public.organisations set tagline = 'hijack' where id = $1 returning id", [org])).toHaveLength(0);
    expect(await as(ADMIN, "update public.organisations set tagline = 'Desks and community' where id = $1 returning id", [org])).toHaveLength(1);
    await expect(as(ADMIN, "update public.organisations set verified_at = now() where id = $1", [org])).rejects.toThrow(/verification/);
  });

  it("are not extended to other people by an admin or a stranger: admins are added by the server only", async () => {
    await expect(as(ADMIN, "insert into public.organisation_admins (organisation_id, user_id) values ($1, $2)", [org, STRANGER])).rejects.toThrow();
    await expect(as(ADMIN, "insert into public.organisation_admins (organisation_id, user_id) values ($1, $2)", [org, FRIEND])).rejects.toThrow();
    await expect(as(STRANGER, "insert into public.organisation_admins (organisation_id, user_id) values ($1, $2)", [org, STRANGER])).rejects.toThrow();
    // The server (here, the superuser) can add one, and the rest of the tests use that admin.
    await db.query("insert into public.organisation_admins (organisation_id, user_id) values ($1, $2)", [org, FRIEND]);
  });

  it("are verified and hidden by moderators, with a log entry", async () => {
    await expect(as(ADMIN, "select public.moderate_organisation($1, 'verify')", [org])).rejects.toThrow(/Moderators only/);
    await as(MOD, "select public.moderate_organisation($1, 'verify', 'Checked registration')", [org]);
    const [row] = await asAnon("select verified_at from public.organisations");
    expect((row as { verified_at: string | null }).verified_at).not.toBeNull();
    await as(MOD, "select public.moderate_organisation($1, 'hide')", [org]);
    expect(await asAnon("select id from public.organisations")).toHaveLength(0);
    expect(await as(ADMIN, "select id from public.organisations")).toHaveLength(1);
    const log = await as<{ action: string }>(MOD, "select action from public.moderation_log order by created_at");
    expect(log.map((l) => l.action)).toEqual(["organisation.verify", "organisation.hide"]);
  });

  it("can be restored by a moderator, and are public again", async () => {
    await as(MOD, "select public.moderate_organisation($1, 'restore')", [org]);
    expect(await as(STRANGER, "select id from public.organisations where id = $1", [org])).toHaveLength(1);
  });
});
