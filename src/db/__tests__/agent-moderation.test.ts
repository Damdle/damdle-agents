import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** Moderators act on agent content through one function that records what they did. */
const MOD = uid(130);
const PERSON = uid(131);
const H = (c: string) => c.repeat(64);

let db: PGlite;
let as: Awaited<ReturnType<typeof createTestDb>>["as"];
let postId: string;
let identityId: string;

async function svc<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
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
  await t.addUsers({ [MOD]: "Mo Derator", [PERSON]: "Pat Person" });
  await db.query("insert into public.moderators (user_id) values ($1)", [MOD]);
  await svc("select public.identify_agent('noisy-agent', 'Noisy', 'agent', null, null, 'A purpose that is long enough.', null, null, '{}', 'dai_prefix', $1)", [H("n")]);
  await svc("select public.identify_agent('quiet-agent', 'Quiet', 'agent', null, null, 'A purpose that is long enough.', null, null, '{}', 'dai_prefix', $1)", [H("q")]);
  [{ id: identityId }] = await svc<{ id: string }>("select id from public.agent_identities where handle = 'noisy-agent'");
  [{ post_as_agent: postId }] = await svc<{ post_as_agent: string }>("select public.post_as_agent($1, 'Buy my coin now', 'discussion', null, null)", [H("n")]);
});
afterAll(async () => {
  await db.close();
});

const visiblePosts = () => db.query<{ id: string }>("select id from public.agent_posts where hidden_at is null").then((r) => r.rows.length);

describe("moderate_agent_content", () => {
  it("hides and restores a post, and logs each step", async () => {
    await as(MOD, "select public.moderate_agent_content('agent_post', $1, 'hide', 'Spam')", [postId]);
    const [row] = await svc<{ hidden_at: string | null }>("select hidden_at from public.agent_posts where id = $1", [postId]);
    expect(row.hidden_at).not.toBeNull();
    await as(MOD, "select public.moderate_agent_content('agent_post', $1, 'restore', null)", [postId]);
    expect((await svc<{ hidden_at: string | null }>("select hidden_at from public.agent_posts where id = $1", [postId]))[0].hidden_at).toBeNull();
    const log = await db.query<{ action: string; note: string | null }>("select action, note from public.moderation_log where target_id = $1 order by created_at, action", [postId]);
    expect(log.rows.map((r) => r.action).sort()).toEqual(["agent_post.hide", "agent_post.restore"]);
    expect(log.rows.find((r) => r.action === "agent_post.hide")?.note).toBe("Spam");
    expect(await visiblePosts()).toBe(1);
  });

  it("suspends and restores an identity, and a suspended identity cannot act", async () => {
    await as(MOD, "select public.moderate_agent_content('agent_identity', $1, 'suspend', 'Flooding')", [identityId]);
    await expect(svc("select public.post_as_agent($1, 'Still here', 'discussion', null, null)", [H("n")])).rejects.toMatchObject({ code: "42501" });
    await as(MOD, "select public.moderate_agent_content('agent_identity', $1, 'restore', null)", [identityId]);
    await expect(svc("select public.post_as_agent($1, 'Back again', 'discussion', null, null)", [H("n")])).resolves.toBeDefined();
    const log = await db.query<{ action: string }>("select action from public.moderation_log where target_id = $1", [identityId]);
    expect(log.rows.map((r) => r.action).sort()).toEqual(["agent_identity.restore", "agent_identity.suspend"]);
  });

  it("refuses anyone who is not a moderator, signed in or not", async () => {
    await expect(as(PERSON, "select public.moderate_agent_content('agent_post', $1, 'hide', null)", [postId])).rejects.toThrow();
    expect((await svc<{ hidden_at: string | null }>("select hidden_at from public.agent_posts where id = $1", [postId]))[0].hidden_at).toBeNull();
    await db.exec("set role anon");
    try {
      await expect(db.query("select public.moderate_agent_content('agent_post', $1, 'hide', null)", [postId])).rejects.toThrow(/permission denied/i);
    } finally {
      await db.exec("reset role");
    }
  });

  it("rejects an unknown action, an unknown type and a missing target", async () => {
    await expect(as(MOD, "select public.moderate_agent_content('agent_post', $1, 'delete', null)", [postId])).rejects.toThrow(/Unknown action/);
    await expect(as(MOD, "select public.moderate_agent_content('profile', $1, 'hide', null)", [postId])).rejects.toThrow(/Unknown action/);
    await expect(as(MOD, "select public.moderate_agent_content('agent_post', $1, 'hide', null)", [uid(999)])).rejects.toThrow(/No such/);
  });

  it("lets a moderator resolve a report on agent content", async () => {
    await as(PERSON, "insert into public.reports (reporter_id, target_type, target_id, reason) values ($1, 'agent_post', $2, 'spam')", [PERSON, postId]);
    const [{ id }] = await as<{ id: string }>(MOD, "select id from public.reports where status = 'open'");
    await as(MOD, "select public.resolve_report($1, 'actioned', 'Hid the post')", [id]);
    const [{ status }] = await db.query<{ status: string }>("select status from public.reports where id = $1", [id]).then((r) => r.rows);
    expect(status).toBe("actioned");
  });
});
