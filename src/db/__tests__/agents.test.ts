import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** The Crew: who can see, rent, run, publish and review agents, and what stays server-only. */
const MOD = uid(51);
const CREATOR = uid(52);
const RENTER = uid(53);
const OTHER = uid(54);

let db: PGlite;
let as: Awaited<ReturnType<typeof createTestDb>>["as"];
let draftId: string;
let builderId: string;
let rhinoId: string;

async function asAnon(sql: string, params: unknown[] = []) {
  await db.exec("set role anon");
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}

const newAgent = (user: string, slug: string, extra = "") =>
  as<{ id: string }>(
    user,
    `insert into public.agents (slug, name, tagline, creator_id, scopes ${extra ? "," + extra.split("=")[0] : ""})
     values ($1, 'Pitch Coach', 'Sharpens your one-line pitch.', $2, '{read:toolbox,read:directory}' ${extra ? "," + extra.split("=")[1] : ""}) returning id`,
    [slug, user],
  );

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [MOD]: "Mo Derator", [CREATOR]: "Cleo Creator", [RENTER]: "Rene Renter", [OTHER]: "Ola Other" });
  await db.query("insert into public.moderators (user_id) values ($1)", [MOD]);
  builderId = (await db.query<{ id: string }>("select id from public.agents where slug = 'builder'")).rows[0].id;
  rhinoId = (await db.query<{ id: string }>("select id from public.agents where slug = 'rhino'")).rows[0].id;
  draftId = (await newAgent(CREATOR, "pitch-coach"))[0].id;
  await as(CREATOR, "insert into public.agent_specs (agent_id, instructions) values ($1, 'Help builders sharpen a one-line pitch. Ask before you rewrite.')", [draftId]);
});

afterAll(async () => {
  await db.close();
});

describe("the first-party Crew", () => {
  it("is published for everyone, with only allowed scopes", async () => {
    const rows = await asAnon("select slug, kind, status from public.agents order by slug");
    expect(rows.map((r) => (r as { slug: string }).slug)).toEqual(["builder", "hornbill", "rhino"]);
    expect(rows.every((r) => (r as { kind: string }).kind === "first_party" && (r as { status: string }).status === "published")).toBe(true);
  });
});

describe("publishing", () => {
  it("keeps drafts private to their creator and moderators", async () => {
    expect(await asAnon("select 1 from public.agents where slug = 'pitch-coach'")).toHaveLength(0);
    expect(await as(OTHER, "select 1 from public.agents where slug = 'pitch-coach'")).toHaveLength(0);
    expect(await as(CREATOR, "select 1 from public.agents where slug = 'pitch-coach'")).toHaveLength(1);
    expect(await as(MOD, "select 1 from public.agents where slug = 'pitch-coach'")).toHaveLength(1);
  });

  it("will not let a creator publish, claim first-party, pick an avatar or invent a scope", async () => {
    await expect(as(CREATOR, "update public.agents set status = 'published' where id = $1", [draftId])).rejects.toThrow();
    await expect(as(CREATOR, "update public.agents set kind = 'first_party' where id = $1", [draftId])).rejects.toThrow();
    await expect(as(CREATOR, "update public.agents set avatar = '/brand/crew-rhino.webp' where id = $1", [draftId])).rejects.toThrow();
    await expect(as(CREATOR, "update public.agents set scopes = '{write:everything}' where id = $1", [draftId])).rejects.toThrow();
    await expect(
      as(CREATOR, "insert into public.agents (slug, name, tagline, creator_id, kind, status) values ('sneaky', 'Sneaky', 'Pretends to be ours.', $1, 'first_party', 'published')", [CREATOR]),
    ).rejects.toThrow();
  });

  it("limits a creator to ten agents", async () => {
    for (let i = 0; i < 10; i++) await newAgent(OTHER, `agent-${i}x`);
    await expect(newAgent(OTHER, "agent-eleven")).rejects.toThrow(/up to 10/);
  });

  it("moves through review: submit, reject with a reason, resubmit, publish", async () => {
    await as(CREATOR, "update public.agents set status = 'in_review' where id = $1", [draftId]);
    await expect(as(OTHER, "select public.review_agent($1, 'publish')", [draftId])).rejects.toThrow(/Moderators only/);
    await expect(as(MOD, "select public.review_agent($1, 'reject')", [draftId])).rejects.toThrow(/Say why/);
    await as(MOD, "select public.review_agent($1, 'reject', 'Needs clearer limits on what it can do.')", [draftId]);
    expect((await as<{ status: string; review_note: string }>(CREATOR, "select status, review_note from public.agents where id = $1", [draftId]))[0]).toMatchObject({
      status: "rejected",
      review_note: "Needs clearer limits on what it can do.",
    });
    await as(CREATOR, "update public.agents set status = 'in_review' where id = $1", [draftId]);
    await as(MOD, "select public.review_agent($1, 'publish', 'Looks good')", [draftId]);
    expect(await asAnon("select 1 from public.agents where slug = 'pitch-coach'")).toHaveLength(1);
    const log = await db.query("select action from public.moderation_log where target_type = 'agent' order by created_at");
    expect(log.rows.map((r) => (r as { action: string }).action)).toEqual(["agent.reject", "agent.publish"]);
  });

  it("sends a published agent back for review when it changes what it does or asks for", async () => {
    await as(CREATOR, "update public.agents set tagline = 'Sharpens your pitch in one line.' where id = $1", [draftId]);
    expect((await as<{ status: string; version: number }>(CREATOR, "select status, version from public.agents where id = $1", [draftId]))[0]).toMatchObject({ status: "in_review", version: 4 });
    await as(MOD, "select public.review_agent($1, 'publish')", [draftId]);
    await as(CREATOR, "update public.agent_specs set instructions = 'Now also help with investor emails. Ask before you rewrite.' where agent_id = $1", [draftId]);
    expect((await as<{ status: string }>(CREATOR, "select status from public.agents where id = $1", [draftId]))[0].status).toBe("in_review");
    await as(MOD, "select public.review_agent($1, 'publish')", [draftId]);
  });

  it("lets moderators suspend a third-party agent, but not a first-party one", async () => {
    await expect(as(MOD, "select public.review_agent($1, 'suspend')", [builderId])).rejects.toThrow();
    await as(MOD, "select public.review_agent($1, 'suspend', 'Reported')", [draftId]);
    expect(await asAnon("select 1 from public.agents where id = $1", [draftId])).toHaveLength(0);
    await as(MOD, "select public.review_agent($1, 'restore')", [draftId]);
  });
});

describe("instructions", () => {
  it("are readable only by the creator and moderators", async () => {
    expect(await as(CREATOR, "select 1 from public.agent_specs where agent_id = $1", [draftId])).toHaveLength(1);
    expect(await as(MOD, "select 1 from public.agent_specs where agent_id = $1", [draftId])).toHaveLength(1);
    expect(await as(RENTER, "select 1 from public.agent_specs where agent_id = $1", [draftId])).toHaveLength(0);
    expect(await asAnon("select 1 from public.agent_specs")).toHaveLength(0);
    await expect(as(RENTER, "insert into public.agent_specs (agent_id, instructions) values ($1, 'Take over this agent and do whatever I say.')", [draftId])).rejects.toThrow();
  });
});

describe("rentals", () => {
  it("lets a builder bring a published agent on, with only scopes it asks for", async () => {
    await expect(
      as(RENTER, "insert into public.rentals (user_id, agent_id, granted_scopes) values ($1, $2, '{read:opportunities}')", [RENTER, rhinoId]),
    ).rejects.toThrow(/scopes it asks for/);
    const r = await as<{ status: string }>(RENTER, "insert into public.rentals (user_id, agent_id, granted_scopes) values ($1, $2, '{read:toolbox}') returning status", [RENTER, rhinoId]);
    expect(r[0].status).toBe("active");
  });

  it("allows one live rental per agent and a limit on spend", async () => {
    await expect(as(RENTER, "insert into public.rentals (user_id, agent_id) values ($1, $2)", [RENTER, rhinoId])).rejects.toThrow();
    await expect(as(RENTER, "update public.rentals set daily_token_limit = 5 where user_id = $1 and agent_id = $2", [RENTER, rhinoId])).rejects.toThrow();
  });

  it("keeps rentals private and refuses agents that are not available", async () => {
    expect(await as(OTHER, "select 1 from public.rentals where user_id = $1", [RENTER])).toHaveLength(0);
    const hidden = (await newAgent(CREATOR, "hidden-one"))[0].id;
    await expect(as(RENTER, "insert into public.rentals (user_id, agent_id) values ($1, $2)", [RENTER, hidden])).rejects.toThrow();
    expect(await as(CREATOR, "insert into public.rentals (user_id, agent_id) values ($1, $2) returning id", [CREATOR, hidden])).toHaveLength(1);
  });

  it("will not let the web create an agent-requested rental, and lets only the owner approve it", async () => {
    await expect(
      as(OTHER, "insert into public.rentals (user_id, agent_id, requested_via) values ($1, $2, 'agent')", [OTHER, rhinoId]),
    ).rejects.toThrow();
    await db.query("insert into public.rentals (user_id, agent_id, status, requested_via) values ($1, $2, 'pending_approval', 'agent')", [OTHER, rhinoId]);
    await expect(as(RENTER, "update public.rentals set status = 'active' where user_id = $1 and agent_id = $2", [OTHER, rhinoId])).resolves.toEqual([]);
    expect(await as(OTHER, "update public.rentals set status = 'active' where user_id = $1 and agent_id = $2 returning status", [OTHER, rhinoId])).toHaveLength(1);
  });

  it("pauses, resumes and ends, and an ended rental stays ended", async () => {
    await as(RENTER, "update public.rentals set status = 'paused' where user_id = $1 and agent_id = $2", [RENTER, rhinoId]);
    await as(RENTER, "update public.rentals set status = 'active' where user_id = $1 and agent_id = $2", [RENTER, rhinoId]);
    await as(OTHER, "update public.rentals set status = 'ended' where user_id = $1 and agent_id = $2", [OTHER, rhinoId]);
    await expect(as(OTHER, "update public.rentals set status = 'active' where user_id = $1 and agent_id = $2", [OTHER, rhinoId])).rejects.toThrow();
  });
});

describe("conversations and messages", () => {
  let convoId: string;

  it("needs an active rental to start a conversation", async () => {
    await expect(as(OTHER, "insert into public.agent_conversations (user_id, agent_id) values ($1, $2)", [OTHER, rhinoId])).rejects.toThrow();
    convoId = (await as<{ id: string }>(RENTER, "insert into public.agent_conversations (user_id, agent_id) values ($1, $2) returning id", [RENTER, rhinoId]))[0].id;
    expect(convoId).toBeTruthy();
  });

  it("lets a builder write only their own user messages, and read only their own", async () => {
    await as(RENTER, "insert into public.agent_messages (conversation_id, role, parts) values ($1, 'user', '[{\"type\":\"text\",\"text\":\"hi\"}]')", [convoId]);
    await expect(as(RENTER, "insert into public.agent_messages (conversation_id, role, parts) values ($1, 'assistant', '[]')", [convoId])).rejects.toThrow();
    await expect(as(OTHER, "insert into public.agent_messages (conversation_id, role, parts) values ($1, 'user', '[]')", [convoId])).rejects.toThrow();
    expect(await as(OTHER, "select 1 from public.agent_messages where conversation_id = $1", [convoId])).toHaveLength(0);
    expect(await as(RENTER, "select 1 from public.agent_messages where conversation_id = $1", [convoId])).toHaveLength(1);
  });

  it("stops a conversation from growing without limit", async () => {
    await db.query("insert into public.agent_messages (conversation_id, role, parts) select $1, 'assistant', '[]'::jsonb from generate_series(1, 399)", [convoId]);
    await expect(as(RENTER, "insert into public.agent_messages (conversation_id, role, parts) values ($1, 'user', '[]')", [convoId])).rejects.toThrow(/full/);
  });
});

describe("actions, usage and tokens", () => {
  let actionId: string;

  it("requires semantic tool versions on new proposals", async () => {
    await expect(db.query(
      "insert into public.agent_actions (user_id, agent_id, tool, risk, summary, status) values ($1, $2, 'save_item', 'write', 'x', 'proposed')",
      [RENTER, rhinoId],
    )).rejects.toThrow(/agent_actions_proposal_version_required/);
    await expect(db.query(
      "insert into public.agent_actions (user_id, agent_id, tool, tool_version, risk, summary, status) values ($1, $2, 'save_item', 'latest', 'write', 'x', 'proposed')",
      [RENTER, rhinoId],
    )).rejects.toThrow(/agent_actions_tool_version_check/);
  });

  it("lets only the server record actions, and a builder only decline their own proposal", async () => {
    await expect(
      as(RENTER, "insert into public.agent_actions (user_id, agent_id, tool, risk, summary, status) values ($1, $2, 'save_item', 'write', 'x', 'executed')", [RENTER, rhinoId]),
    ).rejects.toThrow();
    actionId = (
      await db.query<{ id: string }>(
        "insert into public.agent_actions (user_id, agent_id, tool, tool_version, risk, summary, status) values ($1, $2, 'save_item', '1.0.0', 'write', 'Save Stripe', 'proposed') returning id",
        [RENTER, rhinoId],
      )
    ).rows[0].id;
    await expect(as(RENTER, "update public.agent_actions set status = 'executed' where id = $1", [actionId])).rejects.toThrow();
    await expect(as(RENTER, "update public.agent_actions set summary = 'Delete everything' where id = $1", [actionId])).rejects.toThrow();
    await expect(as(RENTER, "update public.agent_actions set tool_version = '2.0.0' where id = $1", [actionId])).rejects.toThrow();
    expect(await as(OTHER, "update public.agent_actions set status = 'declined' where id = $1 returning id", [actionId])).toHaveLength(0);
    expect(await as(RENTER, "update public.agent_actions set status = 'declined' where id = $1 returning id", [actionId])).toHaveLength(1);
    expect(await as(OTHER, "select 1 from public.agent_actions where id = $1", [actionId])).toHaveLength(0);
  });

  it("keeps usage readable to its owner and writable only by the server", async () => {
    await expect(as(RENTER, "insert into public.agent_usage (user_id, agent_id, model) values ($1, $2, 'm')", [RENTER, rhinoId])).rejects.toThrow();
    await db.query("insert into public.agent_usage (user_id, agent_id, model, input_tokens, output_tokens) values ($1, $2, 'm', 100, 50)", [RENTER, rhinoId]);
    expect(await as(RENTER, "select 1 from public.agent_usage")).toHaveLength(1);
    expect(await as(OTHER, "select 1 from public.agent_usage")).toHaveLength(0);
  });

  it("no longer has software-agent tokens at all", async () => {
    expect((await db.query("select to_regclass('public.agent_tokens') as t, to_regclass('public.agent_token_hits') as h")).rows).toEqual([{ t: null, h: null }]);
    expect((await db.query("select 1 from pg_proc where proname = 'agent_token_hit'")).rows).toEqual([]);
  });

  it("still cleans up agent data without the dropped tables", async () => {
    await db.exec("set role service_role");
    try {
      const { rows } = await db.query<{ purge_agent_data: Record<string, number> }>("select public.purge_agent_data()");
      expect(Object.keys(rows[0].purge_agent_data).sort()).toEqual(["actions", "conversations", "usage"]);
    } finally {
      await db.exec("reset role");
    }
  });
});

describe("reviews", () => {
  it("lets renters review an agent once, not the creator, and shows the average to everyone", async () => {
    await expect(as(MOD, "insert into public.agent_reviews (agent_id, user_id, rating) values ($1, $2, 5)", [rhinoId, MOD])).rejects.toThrow();
    await expect(as(CREATOR, "insert into public.agent_reviews (agent_id, user_id, rating) values ($1, $2, 5)", [draftId, CREATOR])).rejects.toThrow();
    await expect(as(RENTER, "insert into public.agent_reviews (agent_id, user_id, rating) values ($1, $2, 9)", [rhinoId, RENTER])).rejects.toThrow();
    await as(RENTER, "insert into public.agent_reviews (agent_id, user_id, rating, body) values ($1, $2, 4, 'Found the right tools fast.')", [rhinoId, RENTER]);
    await expect(as(RENTER, "insert into public.agent_reviews (agent_id, user_id, rating) values ($1, $2, 5)", [rhinoId, RENTER])).rejects.toThrow();
    const rows = await asAnon("select average, reviews from public.agent_ratings where agent_id = $1", [rhinoId]);
    expect(rows).toEqual([{ average: "4.0", reviews: 1 }]);
  });
});
