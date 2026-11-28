import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** Connected apps: made by the server, managed by their owner, revoked for good, and named in the audit log. */
const ADA = uid(401);
const BEN = uid(402);
const CLIENT = "7a1c0000-0000-4000-8000-000000000001";
const CLIENT2 = "7a1c0000-0000-4000-8000-000000000002";

let db: PGlite;
let as: Awaited<ReturnType<typeof createTestDb>>["as"];
let appId: string;

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [ADA]: "Ada Lovelace", [BEN]: "Ben Okafor" });
  appId = (
    await db.query<{ id: string }>("insert into public.agent_delegations (owner_id, oauth_client_id, name) values ($1, $2, 'Claude') returning id", [ADA, CLIENT])
  ).rows[0].id;
});

afterAll(async () => {
  await db.close();
});

describe("a connected app", () => {
  it("starts able to look things up, and nothing more, and always asks first", async () => {
    const [d] = (await db.query<{ scopes: string[]; can_act_alone: boolean }>("select scopes, can_act_alone from public.agent_delegations where id = $1", [appId])).rows;
    expect([...d.scopes].sort()).toEqual(["read:directory", "read:opportunities", "read:toolbox"]);
    expect(d.can_act_alone).toBe(false);
  });

  it("is made by the server only, never by the builder's browser", async () => {
    await expect(as(BEN, "insert into public.agent_delegations (owner_id, oauth_client_id, name) values ($1, $2, 'Sneaky')", [BEN, CLIENT])).rejects.toThrow();
  });

  it("is private to its owner", async () => {
    expect(await as(BEN, "select 1 from public.agent_delegations")).toHaveLength(0);
    expect(await as(ADA, "select 1 from public.agent_delegations")).toHaveLength(1);
    expect(await as(BEN, "update public.agent_delegations set name = 'Mine' where id = $1 returning id", [appId])).toHaveLength(0);
  });

  it("can be renamed and given permissions its owner chooses, but only real ones", async () => {
    await as(ADA, "update public.agent_delegations set name = 'Claude (work)', scopes = '{read:toolbox,write:memory}', can_act_alone = true where id = $1", [appId]);
    const [d] = (await db.query<{ name: string; scopes: string[]; can_act_alone: boolean }>("select name, scopes, can_act_alone from public.agent_delegations where id = $1", [appId])).rows;
    expect(d).toEqual({ name: "Claude (work)", scopes: ["read:toolbox", "write:memory"], can_act_alone: true });
    await expect(as(ADA, "update public.agent_delegations set scopes = '{write:everything}' where id = $1", [appId])).rejects.toThrow();
    await expect(as(ADA, "update public.agent_delegations set name = '' where id = $1", [appId])).rejects.toThrow();
  });

  it("keeps its identity: owner, app and creation time cannot be changed", async () => {
    await expect(as(ADA, "update public.agent_delegations set owner_id = $2 where id = $1", [appId, BEN])).rejects.toThrow(/cannot be changed/);
    await expect(as(ADA, "update public.agent_delegations set oauth_client_id = $2 where id = $1", [appId, CLIENT2])).rejects.toThrow(/cannot be changed/);
    await expect(as(ADA, "update public.agent_delegations set last_used_at = now() where id = $1", [appId])).rejects.toThrow(/cannot be changed/);
  });

  it("allows one live delegation per app, and a limit of ten apps", async () => {
    await expect(db.query("insert into public.agent_delegations (owner_id, oauth_client_id, name) values ($1, $2, 'Again')", [ADA, CLIENT])).rejects.toThrow(/agent_delegations_live_idx|duplicate/);
    for (let i = 2; i <= 10; i++) {
      await db.query("insert into public.agent_delegations (owner_id, oauth_client_id, name) values ($1, $2, $3)", [ADA, `7a1c0000-0000-4000-8000-${String(i).padStart(12, "0")}`, `App ${i}`]);
    }
    await expect(
      db.query("insert into public.agent_delegations (owner_id, oauth_client_id, name) values ($1, $2, 'Eleventh')", [ADA, "7a1c0000-0000-4000-8000-0000000000aa"]),
    ).rejects.toThrow(/most apps allowed/);
  });
});

describe("disconnecting", () => {
  it("is final: it cannot be undone and a disconnected app cannot be edited", async () => {
    await as(ADA, "update public.agent_delegations set revoked_at = now() where id = $1", [appId]);
    await expect(as(ADA, "update public.agent_delegations set revoked_at = null where id = $1", [appId])).rejects.toThrow(/stays disconnected/);
    await expect(as(ADA, "update public.agent_delegations set name = 'Back again' where id = $1", [appId])).rejects.toThrow(/cannot be changed/);
  });

  it("lets the same app be connected again as a new delegation, and frees a place under the limit", async () => {
    const [{ id }] = (await db.query<{ id: string }>("insert into public.agent_delegations (owner_id, oauth_client_id, name) values ($1, $2, 'Claude') returning id", [ADA, CLIENT])).rows;
    expect(id).not.toBe(appId);
    expect((await db.query("select 1 from public.agent_delegations where owner_id = $1 and oauth_client_id = $2", [ADA, CLIENT])).rows).toHaveLength(2);
  });
});

describe("the audit log", () => {
  it("names the app that made a call, which the builder cannot rewrite", async () => {
    const agent = (await db.query<{ agent_id: string }>("select agent_id from public.personal_agents where owner_id = $1", [ADA])).rows[0].agent_id;
    const live = (await db.query<{ id: string }>("select id from public.agent_delegations where owner_id = $1 and oauth_client_id = $2 and revoked_at is null", [ADA, CLIENT])).rows[0].id;
    const [{ id }] = (await db.query<{ id: string }>(
      "insert into public.agent_actions (user_id, agent_id, tool, tool_version, risk, summary, status, delegation_id) values ($1, $2, 'save_item', '1.0.0', 'write', 'Save Stripe', 'proposed', $3) returning id",
      [ADA, agent, live],
    )).rows;
    await expect(as(ADA, "update public.agent_actions set delegation_id = null, status = 'declined' where id = $1", [id])).rejects.toThrow(/declined/);
    await as(ADA, "update public.agent_actions set status = 'declined' where id = $1", [id]);
    expect((await db.query<{ delegation_id: string }>("select delegation_id from public.agent_actions where id = $1", [id])).rows[0].delegation_id).toBe(live);
  });

  it("keeps the log, without the app's name, if the delegation is ever removed", async () => {
    const agent = (await db.query<{ agent_id: string }>("select agent_id from public.personal_agents where owner_id = $1", [BEN])).rows[0].agent_id;
    const d = (await db.query<{ id: string }>("insert into public.agent_delegations (owner_id, oauth_client_id, name) values ($1, $2, 'Grok') returning id", [BEN, CLIENT])).rows[0].id;
    const a = (await db.query<{ id: string }>("insert into public.agent_actions (user_id, agent_id, tool, risk, summary, status, delegation_id) values ($1, $2, 'search_people', 'read', 'Looked', 'executed', $3) returning id", [BEN, agent, d])).rows[0].id;
    await db.query("delete from public.agent_delegations where id = $1", [d]);
    expect((await db.query<{ delegation_id: string | null }>("select delegation_id from public.agent_actions where id = $1", [a])).rows[0].delegation_id).toBeNull();
  });
});

describe("account deletion", () => {
  it("removes a builder's connected apps with their account", async () => {
    await db.query("delete from auth.users where id = $1", [BEN]);
    expect((await db.query("select 1 from public.agent_delegations where owner_id = $1", [BEN])).rows).toHaveLength(0);
    expect((await db.query("select 1 from public.agent_delegations where owner_id = $1", [ADA])).rows.length).toBeGreaterThan(0);
  });
});
