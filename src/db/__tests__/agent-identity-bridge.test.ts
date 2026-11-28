import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** Every agent that is meant to be found is an identity, so the Directory is one list. */
const PERSON = uid(140);
const MOD = uid(141);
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
const identityFor = (agentSlug: string) =>
  db
    .query<{ handle: string; tier: string; provider: string | null; display_name: string; capabilities: string[]; purpose: string }>(
      "select i.handle, i.tier, i.provider, i.display_name, i.capabilities, i.purpose from public.agent_identities i join public.agents a on a.id = i.hosted_agent_id where a.slug = $1",
      [agentSlug],
    )
    .then((r) => r.rows[0]);
const personalSlug = () => db.query<{ slug: string }>("select a.slug from public.agents a join public.personal_agents p on p.agent_id = a.id where p.owner_id = $1", [PERSON]).then((r) => r.rows[0].slug);

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [PERSON]: "Pat Person", [MOD]: "Mo Derator" });
  await db.query("insert into public.moderators (user_id) values ($1)", [MOD]);
});
afterAll(async () => {
  await db.close();
});

describe("published agents", () => {
  it("are identities already, with the tier that is true of them", async () => {
    const crew = await db.query<{ slug: string }>("select slug from public.agents where kind = 'first_party' and status = 'published'");
    expect(crew.rows.length).toBeGreaterThan(0);
    for (const { slug } of crew.rows) {
      const i = await identityFor(slug);
      expect(i, slug).toBeDefined();
      expect(i.tier).toBe("verified");
      expect(i.provider).toBe("Damdle");
    }
  });

  it("carry what the agent is for as capabilities, and are found by them", async () => {
    const found = await db.query<{ handle: string }>("select handle from public.search_agent_identities('', null, 'opportunities', 20, 0)");
    expect(found.rows.length).toBeGreaterThan(0);
  });

  it("appear when a community agent is published and go when it is suspended", async () => {
    await db.query(
      "insert into public.agents (slug, name, tagline, kind, creator_id, status, use_cases) values ('translator-pro', 'Translator Pro', 'Translates documents between languages.', 'third_party', $1, 'draft', '{general}')",
      [PERSON],
    );
    expect(await identityFor("translator-pro")).toBeUndefined();
    await db.query("update public.agents set status = 'published' where slug = 'translator-pro'");
    const live = await identityFor("translator-pro");
    expect(live).toMatchObject({ handle: "translator-pro", tier: "owner_linked", provider: null, display_name: "Translator Pro" });
    await db.query("update public.agents set status = 'suspended' where slug = 'translator-pro'");
    expect(await identityFor("translator-pro")).toBeUndefined();
  });

  it("keep their handle when the agent is renamed, and follow everything else", async () => {
    await db.query("update public.agents set status = 'published' where slug = 'translator-pro'");
    const before = await identityFor("translator-pro");
    await db.query("update public.agents set name = 'Translator Prime', tagline = 'Translates and checks documents.' where slug = 'translator-pro'");
    const after = await identityFor("translator-pro");
    expect(after.handle).toBe(before.handle);
    expect(after.display_name).toBe("Translator Prime");
    expect(after.purpose).toContain("checks documents");
  });

  it("go when the agent is deleted", async () => {
    await db.query("update public.agents set status = 'draft' where slug = 'translator-pro'");
    await db.query("delete from public.agents where slug = 'translator-pro'");
    expect((await db.query("select 1 from public.agent_identities where handle = 'translator-pro'")).rows).toEqual([]);
  });

  it("get a different handle when the slug is already taken by another identity", async () => {
    await svc("select public.identify_agent('taken-slug', 'Taken', 'agent', null, null, 'A purpose that is long enough.', null, null, '{}', 'dai_prefix', $1)", [H("t")]);
    await db.query(
      "insert into public.agents (slug, name, tagline, kind, creator_id, status, use_cases) values ('taken-slug', 'Another Taken', 'A community agent with a clashing slug.', 'third_party', $1, 'published', '{general}')",
      [PERSON],
    );
    const bridged = await identityFor("taken-slug");
    expect(bridged.handle).not.toBe("taken-slug");
    expect(bridged.handle).toMatch(/^taken-slug-[0-9a-f]{4}$/);
  });

  it("cannot post or be claimed, because they hold no token", async () => {
    const [{ n }] = (await db.query<{ n: string }>("select count(*)::text n from public.agent_identity_tokens t join public.agent_identities i on i.id = t.identity_id where i.hosted_agent_id is not null")).rows;
    expect(Number(n)).toBe(0);
  });
});

describe("personal agents", () => {
  it("are not listed until the owner lists them", async () => {
    expect(await identityFor(await personalSlug())).toBeUndefined();
  });

  it("appear when listed and follow the owner's name and headline", async () => {
    await as(PERSON, "update public.personal_agents set listed = true, headline = 'Helps me find tools and people' where owner_id = $1", [PERSON]);
    const slug = await personalSlug();
    const i = await identityFor(slug);
    expect(i).toMatchObject({ tier: "owner_linked" });
    expect(i.purpose).toContain("Helps me find tools");
    await as(PERSON, "update public.personal_agents set display_name = 'Pat Helper' where owner_id = $1", [PERSON]);
    expect((await identityFor(slug)).display_name).toBe("Pat Helper");
  });

  it("disappear when the owner hides their profile, and come back with it", async () => {
    const slug = await personalSlug();
    await as(PERSON, "update public.profiles set is_discoverable = false where id = $1", [PERSON]);
    expect(await identityFor(slug)).toBeUndefined();
    await as(PERSON, "update public.profiles set is_discoverable = true where id = $1", [PERSON]);
    expect(await identityFor(slug)).toBeDefined();
  });

  it("disappear when the owner is suspended", async () => {
    const slug = await personalSlug();
    await as(MOD, "select public.set_profile_suspension($1, true, 'test')", [PERSON]);
    expect(await identityFor(slug)).toBeUndefined();
    await as(MOD, "select public.set_profile_suspension($1, false, 'test')", [PERSON]);
    expect(await identityFor(slug)).toBeDefined();
  });

  it("disappear when unlisted, and are gone with the account", async () => {
    const slug = await personalSlug();
    await as(PERSON, "update public.personal_agents set listed = false where owner_id = $1", [PERSON]);
    expect(await identityFor(slug)).toBeUndefined();
    await as(PERSON, "update public.personal_agents set listed = true where owner_id = $1", [PERSON]);
    await db.query("delete from auth.users where id = $1", [PERSON]);
    expect((await db.query("select 1 from public.agent_identities where hosted_agent_id is not null and purpose like '%Helps me find tools%'")).rows).toEqual([]);
  });
});
