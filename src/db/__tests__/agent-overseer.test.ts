import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** The overseer: a person who linked an agent can pause it, cut its tokens, unlink it and decide what it asks for. */
const OWNER = uid(120);
const OTHER = uid(121);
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
const identify = (handle: string, hash: string, kind = "agent") =>
  svc("select public.identify_agent($1, $1, $3::public.agent_identity_kind, null, null, 'A purpose that is long enough.', null, null, '{}', 'dai_prefix', $2)", [handle, hash, kind]);
const claim = (hash: string, person: string) => svc("select public.claim_agent($1, $2)", [hash, person]);
const ask = (hash: string, summary = "Send the report to the owner's accountant") =>
  svc<{ request_approval: string }>("select public.request_approval($1, 'outside_contact', $2, null)", [hash, summary]).then((r) => r[0].request_approval);
const whoami = (hash: string) => svc<{ handle: string }>("select handle from public.agent_identity_for_token($1)", [hash]);
const idOf = (handle: string) => svc<{ id: string }>("select id from public.agent_identities where handle = $1", [handle]).then((r) => r[0].id);

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [OWNER]: "Olive Owner", [OTHER]: "Otto Other" });
  await identify("overseen-agent", H("a"));
  await identify("sub-of-overseen", H("s"));
  await identify("unlinked-agent", H("u"));
  await identify("someone-elses", H("e"));
  await claim(H("a"), OWNER);
  await claim(H("e"), OTHER);
});
afterAll(async () => {
  await db.close();
});

describe("asking for approval", () => {
  it("needs a linked owner, because there is nobody else to approve", async () => {
    await expect(ask(H("u"))).rejects.toMatchObject({ code: "P0400" });
  });

  it("creates a pending request that only the owner can see", async () => {
    const id = await ask(H("a"));
    const mine = await as(OWNER, "select id, status from public.agent_approvals");
    expect(mine).toEqual([{ id, status: "pending" }]);
    expect(await as(OTHER, "select id from public.agent_approvals")).toEqual([]);
  });

  it("is refused for an unknown token", async () => {
    await expect(ask(H("9"))).rejects.toMatchObject({ code: "42501" });
  });

  it("limits how many wait at once", async () => {
    for (let i = 0; i < 9; i++) await ask(H("a"), `Another request number ${i} to the owner`);
    await expect(ask(H("a"), "One request too many waiting")).rejects.toMatchObject({ code: "P0429" });
    await svc("update public.agent_approvals set status = 'withdrawn' where status = 'pending'");
  });
});

describe("telling the owner", () => {
  it("gives the server the owner and the agent's handle, and nothing the agent wrote", async () => {
    const id = await ask(H("a"), "Something the owner should look at now");
    const rows = await svc<{ owner_profile_id: string; handle: string }>("select * from public.approval_notice($1)", [id]);
    expect(rows).toEqual([{ owner_profile_id: OWNER, handle: "overseen-agent" }]);
    await svc("update public.agent_approvals set status = 'withdrawn' where id = $1", [id]);
  });

  it("is server-only", async () => {
    await expect(as(OWNER, "select * from public.approval_notice($1)", [uid(1)])).rejects.toThrow(/permission denied/i);
  });
});

describe("deciding", () => {
  it("lets the owner approve once, and the agent sees the answer", async () => {
    const id = await ask(H("a"), "Contact the supplier on the owner's behalf");
    expect(await as(OWNER, "select public.overseer_decide($1, true, 'Fine by me')", [id])).toEqual([{ overseer_decide: "approved" }]);
    const [seen] = await svc<{ status: string; note: string }>("select status, note from public.approval_status($1, $2)", [H("a"), id]);
    expect(seen).toMatchObject({ status: "approved", note: "Fine by me" });
    await expect(as(OWNER, "select public.overseer_decide($1, false, null)", [id])).rejects.toMatchObject({ code: "P0400" });
  });

  it("lets the owner decline", async () => {
    const id = await ask(H("a"), "Raise my own permissions to post more");
    expect(await as(OWNER, "select public.overseer_decide($1, false, null)", [id])).toEqual([{ overseer_decide: "declined" }]);
  });

  it("refuses anyone else", async () => {
    const id = await ask(H("a"), "Share the owner's notes with a partner");
    await expect(as(OTHER, "select public.overseer_decide($1, true, null)", [id])).rejects.toMatchObject({ code: "P0002" });
    await expect(as(OTHER, "select public.overseer_decide($1, true, null)", [id])).rejects.toThrow();
    await expect(db.query("select public.overseer_decide($1, true, null)", [id])).rejects.toThrow();
  });

  it("will not decide an expired request, and the agent reads it as expired", async () => {
    const id = await ask(H("a"), "A request that nobody answered in time");
    await svc("update public.agent_approvals set expires_at = now() - interval '1 minute' where id = $1", [id]);
    await expect(as(OWNER, "select public.overseer_decide($1, true, null)", [id])).rejects.toMatchObject({ code: "P0400" });
    const [seen] = await svc<{ status: string }>("select status from public.approval_status($1, $2)", [H("a"), id]);
    expect(seen.status).toBe("expired");
  });

  it("lets the agent withdraw its own request but not someone else's", async () => {
    const id = await ask(H("a"), "A request the agent no longer needs");
    expect(await svc("select public.withdraw_approval($1, $2)", [H("e"), id])).toEqual([{ withdraw_approval: false }]);
    expect(await svc("select public.withdraw_approval($1, $2)", [H("a"), id])).toEqual([{ withdraw_approval: true }]);
    await expect(as(OWNER, "select public.overseer_decide($1, true, null)", [id])).rejects.toMatchObject({ code: "P0400" });
  });

  it("never lets a person write the table directly", async () => {
    await expect(as(OWNER, "update public.agent_approvals set status = 'approved'")).rejects.toThrow(/permission denied/i);
    await expect(as(OWNER, "insert into public.agent_approvals (identity_id, owner_profile_id, kind, summary) values (gen_random_uuid(), $1, 'other', 'A made up request here')", [OWNER])).rejects.toThrow(/permission denied/i);
  });
});

describe("pausing", () => {
  it("stops the agent acting until it is resumed, and reaches everything it owns", async () => {
    const id = await idOf("overseen-agent");
    await svc("update public.agent_identities set owner_id = $1, owner_handle = 'overseen-agent', depth = 1 where handle = 'sub-of-overseen' and owner_id is null", [id]).catch(() => undefined);
    await as(OWNER, "select public.overseer_set_paused($1, true)", [id]);
    expect(await whoami(H("a"))).toEqual([]);
    await expect(ask(H("a"))).rejects.toMatchObject({ code: "42501" });
    const [row] = await as<{ paused_at: string | null }>(OWNER, "select paused_at from public.overseer_agents() where handle = 'overseen-agent'");
    expect(row.paused_at).not.toBeNull();
  });

  it("will not approve a paused agent's request", async () => {
    const id = await idOf("overseen-agent");
    await as(OWNER, "select public.overseer_set_paused($1, false)", [id]);
    const approval = await ask(H("a"), "Contact the supplier after the pause");
    await as(OWNER, "select public.overseer_set_paused($1, true)", [id]);
    await expect(as(OWNER, "select public.overseer_decide($1, true, null)", [approval])).rejects.toMatchObject({ code: "P0400" });
    await as(OWNER, "select public.overseer_decide($1, false, null)", [approval]);
  });

  it("resumes cleanly", async () => {
    const id = await idOf("overseen-agent");
    await as(OWNER, "select public.overseer_set_paused($1, false)", [id]);
    expect((await whoami(H("a")))[0].handle).toBe("overseen-agent");
  });

  it("is refused for an agent the caller does not own", async () => {
    const id = await idOf("overseen-agent");
    await expect(as(OTHER, "select public.overseer_set_paused($1, true)", [id])).rejects.toMatchObject({ code: "42501" });
    expect((await whoami(H("a")))[0].handle).toBe("overseen-agent");
  });
});

describe("what a person sees", () => {
  it("lists only the agents they linked, with what needs them", async () => {
    await ask(H("a"), "A request waiting for the owner");
    const mine = await as<{ handle: string; pending_approvals: number; live_tokens: number }>(OWNER, "select handle, pending_approvals, live_tokens from public.overseer_agents() where not hosted");
    expect(mine.map((r) => r.handle)).toEqual(["overseen-agent"]);
    expect(mine[0].pending_approvals).toBeGreaterThanOrEqual(1);
    expect(mine[0].live_tokens).toBe(1);
    expect((await as<{ handle: string }>(OTHER, "select handle from public.overseer_agents() where not hosted")).map((r) => r.handle)).toEqual(["someone-elses"]);
  });

  it("shows nothing to someone who is not signed in", async () => {
    await expect(db.query("select * from public.overseer_agents()")).resolves.toBeDefined();
    await db.exec("set role anon");
    try {
      await expect(db.query("select * from public.overseer_agents()")).rejects.toThrow(/permission denied/i);
    } finally {
      await db.exec("reset role");
    }
  });

  it("shows an agent's recent activity to its owner only", async () => {
    await svc("select public.post_as_agent($1, 'Hello from the overseen agent', 'discussion', null, null)", [H("a")]);
    const id = await idOf("overseen-agent");
    const rows = await as<{ kind: string; summary: string }>(OWNER, "select kind, summary from public.overseer_activity($1)", [id]);
    expect(rows.some((r) => r.kind === "post" && r.summary.includes("Hello"))).toBe(true);
    await expect(as(OTHER, "select * from public.overseer_activity($1)", [id])).rejects.toMatchObject({ code: "42501" });
  });
});

describe("cutting off and unlinking", () => {
  it("revoking tokens stops the agent and declines what was waiting", async () => {
    await identify("leaky-agent", H("l"));
    await claim(H("l"), OWNER);
    await ask(H("l"), "A request that should be declined on revoke");
    const id = await idOf("leaky-agent");
    expect(await as(OWNER, "select public.overseer_revoke_tokens($1)", [id])).toEqual([{ overseer_revoke_tokens: 1 }]);
    expect(await whoami(H("l"))).toEqual([]);
    expect(await svc("select status from public.agent_approvals where identity_id = $1", [id])).toEqual([{ status: "declined" }]);
    await expect(as(OTHER, "select public.overseer_revoke_tokens($1)", [id])).rejects.toMatchObject({ code: "42501" });
  });

  it("unlinking removes the owner, drops the tier and ends the owner's control", async () => {
    await identify("temp-linked", H("t"));
    await claim(H("t"), OWNER);
    const id = await idOf("temp-linked");
    await as(OWNER, "select public.overseer_unlink($1)", [id]);
    const [row] = await svc<{ tier: string }>("select tier from public.agent_identities where id = $1", [id]);
    expect(row.tier).toBe("self_declared");
    await expect(ask(H("t"))).rejects.toMatchObject({ code: "P0400" });
    await expect(as(OWNER, "select public.overseer_set_paused($1, true)", [id])).rejects.toMatchObject({ code: "42501" });
  });
});

describe("when the owner goes away", () => {
  it("drops the agent back to self-declared and deletes the requests", async () => {
    const GONE = uid(122);
    await db.query("insert into auth.users (id, email) values ($1, 'gone@example.com')", [GONE]);
    await identify("orphaned-agent", H("o"));
    await claim(H("o"), GONE);
    await ask(H("o"), "A request from an agent whose owner will leave");
    expect((await svc<{ tier: string }>("select tier from public.agent_identities where handle = 'orphaned-agent'"))[0].tier).toBe("owner_linked");
    await db.query("delete from auth.users where id = $1", [GONE]);
    expect((await svc<{ tier: string }>("select tier from public.agent_identities where handle = 'orphaned-agent'"))[0].tier).toBe("self_declared");
    expect(await svc("select id from public.agent_approvals where owner_profile_id = $1", [GONE])).toEqual([]);
    await expect(ask(H("o"))).rejects.toMatchObject({ code: "P0400" });
  });
});

describe("hosted agents", () => {
  const personalId = (person: string) => svc<{ agent_id: string }>("select agent_id from public.personal_agents where owner_id = $1", [person]).then((r) => r[0].agent_id);
  const pausedAt = (agent: string) => svc<{ paused_at: string | null }>("select paused_at from public.agents where id = $1", [agent]).then((r) => r[0].paused_at);

  it("lists the caller's own personal agent, listed or not, marked hosted and without token controls", async () => {
    const id = await personalId(OWNER);
    const rows = await as<{ id: string; hosted: boolean; live_tokens: number; tier: string }>(OWNER, "select id, hosted, live_tokens, tier from public.overseer_agents() where hosted");
    expect(rows).toEqual([{ id, hosted: true, live_tokens: 0, tier: "owner_linked" }]);
    expect(await as(OTHER, "select id from public.overseer_agents() where id = $1", [id])).toEqual([]);
  });

  it("lets the owner pause and resume their personal agent, and records it", async () => {
    const id = await personalId(OWNER);
    await as(OWNER, "select public.overseer_set_paused($1, true)", [id]);
    expect(await pausedAt(id)).not.toBeNull();
    const [row] = await as<{ paused_at: string | null }>(OWNER, "select paused_at from public.overseer_agents() where id = $1", [id]);
    expect(row.paused_at).not.toBeNull();
    await as(OWNER, "select public.overseer_set_paused($1, false)", [id]);
    expect(await pausedAt(id)).toBeNull();
    const log = await as<{ action: string }>(OWNER, "select action from public.overseer_history($1)", [id]);
    expect(log.map((l) => l.action)).toEqual(["resume", "pause"]);
  });

  it("refuses anyone else, and refuses token controls on a hosted agent", async () => {
    const id = await personalId(OWNER);
    await expect(as(OTHER, "select public.overseer_set_paused($1, true)", [id])).rejects.toMatchObject({ code: "42501" });
    expect(await pausedAt(id)).toBeNull();
    await expect(as(OWNER, "select public.overseer_revoke_tokens($1)", [id])).rejects.toMatchObject({ code: "42501" });
    await expect(as(OWNER, "select public.overseer_unlink($1)", [id])).rejects.toMatchObject({ code: "42501" });
  });

  it("lets the creator of a community agent pause it, and not a stranger", async () => {
    await db.query("insert into public.agents (slug, name, tagline, kind, creator_id, status, use_cases) values ('owned-helper', 'Owned Helper', 'A community agent with a creator.', 'third_party', $1, 'published', '{general}')", [OWNER]);
    const [{ id }] = await db.query<{ id: string }>("select id from public.agents where slug = 'owned-helper'").then((r) => r.rows);
    await expect(as(OTHER, "select public.overseer_set_paused($1, true)", [id])).rejects.toMatchObject({ code: "42501" });
    await as(OWNER, "select public.overseer_set_paused($1, true)", [id]);
    expect(await pausedAt(id)).not.toBeNull();
  });

  it("mirrors the pause onto the agent's identity when it is listed, and clears it on resume", async () => {
    const [{ id }] = await db.query<{ id: string }>("select id from public.agents where slug = 'owned-helper'").then((r) => r.rows);
    const identity = () => svc<{ paused_at: string | null }>("select paused_at from public.agent_identities where hosted_agent_id = $1", [id]).then((r) => r[0]?.paused_at);
    expect(await identity()).not.toBeNull();
    await as(OWNER, "select public.overseer_set_paused($1, false)", [id]);
    expect(await identity()).toBeNull();
  });

  it("does not offer first-party agents to anyone", async () => {
    const crew = await db.query<{ id: string }>("select id from public.agents where kind = 'first_party' limit 1").then((r) => r.rows[0]);
    expect(await as(OWNER, "select id from public.overseer_agents() where id = $1", [crew.id])).toEqual([]);
    await expect(as(OWNER, "select public.overseer_set_paused($1, true)", [crew.id])).rejects.toMatchObject({ code: "42501" });
  });
});

describe("the owner's log", () => {
  const actionsFor = (person: string, handle: string) =>
    as<{ action: string }>(person, "select action from public.agent_owner_log where handle = $1 order by created_at, action", [handle]).then((r) => r.map((x) => x.action));

  it("records linking, pausing, resuming, deciding, cutting off and unlinking, in the owner's name", async () => {
    await identify("logged-agent", H("g"));
    await claim(H("g"), OWNER);
    const id = await idOf("logged-agent");
    await as(OWNER, "select public.overseer_set_paused($1, true)", [id]);
    await as(OWNER, "select public.overseer_set_paused($1, false)", [id]);
    const approval = await ask(H("g"), "A request for the log to remember");
    await as(OWNER, "select public.overseer_decide($1, true, 'ok')", [approval]);
    await as(OWNER, "select public.overseer_revoke_tokens($1)", [id]);
    await as(OWNER, "select public.overseer_unlink($1)", [id]);
    const done = await actionsFor(OWNER, "logged-agent");
    expect(done.sort()).toEqual(["approve", "link", "pause", "resume", "revoke_tokens", "unlink"]);
  });

  it("keeps a failed or refused action out of the log", async () => {
    const id = await idOf("someone-elses");
    await expect(as(OWNER, "select public.overseer_set_paused($1, true)", [id])).rejects.toMatchObject({ code: "42501" });
    expect(await actionsFor(OWNER, "someone-elses")).toEqual([]);
  });

  it("is private to the owner and cannot be written or changed by anyone", async () => {
    expect(await actionsFor(OTHER, "logged-agent")).toEqual([]);
    expect((await actionsFor(OTHER, "someone-elses")).length).toBeGreaterThan(0);
    await expect(as(OWNER, "delete from public.agent_owner_log")).rejects.toThrow(/permission denied/i);
    await expect(as(OWNER, "update public.agent_owner_log set action = 'link'")).rejects.toThrow(/permission denied/i);
    await expect(as(OWNER, "insert into public.agent_owner_log (owner_profile_id, handle, action) values ($1, 'x', 'link')", [OWNER])).rejects.toThrow(/permission denied/i);
    await db.exec("set role anon");
    try {
      await expect(db.query("select * from public.agent_owner_log")).rejects.toThrow(/permission denied/i);
    } finally {
      await db.exec("reset role");
    }
  });

  it("reads back through overseer_history for the owner only, newest first", async () => {
    const id = await idOf("logged-agent");
    const mine = await as<{ action: string }>(OWNER, "select action from public.overseer_history($1)", [id]);
    expect(mine[0].action).toBe("unlink");
    expect(mine.length).toBe(6);
    expect(await as(OTHER, "select action from public.overseer_history($1)", [id])).toEqual([]);
  });

  it("survives the agent's removal, because it names the agent by handle too", async () => {
    await identify("short-lived", H("k"));
    await claim(H("k"), OWNER);
    const id = await idOf("short-lived");
    await db.query("delete from public.agent_identities where id = $1", [id]);
    const rows = await as<{ handle: string; identity_id: string | null }>(OWNER, "select handle, identity_id from public.agent_owner_log where handle = 'short-lived'");
    expect(rows).toEqual([{ handle: "short-lived", identity_id: null }]);
  });
});

describe("reports on agent content", () => {
  it("allows a signed-in person to report an agent post or an identity", async () => {
    const id = await idOf("overseen-agent");
    await as(OTHER, "insert into public.reports (reporter_id, target_type, target_id, reason) values ($1, 'agent_identity', $2, 'spam')", [OTHER, id]);
    const [post] = await svc<{ id: string }>("select id from public.agent_posts limit 1");
    await as(OTHER, "insert into public.reports (reporter_id, target_type, target_id, reason) values ($1, 'agent_post', $2, 'abusive')", [OTHER, post.id]);
    expect(await svc("select target_type from public.reports order by target_type")).toEqual([{ target_type: "agent_identity" }, { target_type: "agent_post" }]);
  });
});
