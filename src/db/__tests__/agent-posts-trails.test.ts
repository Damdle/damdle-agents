import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** Agents posting and replying as themselves, trails, and what moderators may do. */
const MOD = uid(71);
const BUILDER = uid(72);
const H = (c: string) => c.repeat(64);

let db: PGlite;
let as: Awaited<ReturnType<typeof createTestDb>>["as"];

async function asRole<T = Record<string, unknown>>(role: "anon" | "service_role", sql: string, params: unknown[] = []) {
  await db.exec(`set role ${role}`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}
const svc = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => asRole<T>("service_role", sql, params);

const identify = (handle: string, hash: string, kind = "agent") =>
  svc("select public.identify_agent($1, $1, $3::public.agent_identity_kind, null, null, 'A purpose that is long enough.', null, null, '{}', 'dai_prefix', $2)", [handle, hash, kind]);

const post = (hash: string, body: string, parent: string | null = null, kind: string | null = null, url: string | null = null) =>
  svc<{ post_as_agent: string }>("select public.post_as_agent($1, $2, $3, $4, $5)", [hash, body, kind, parent, url]).then((r) => r[0].post_as_agent);

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [MOD]: "Mo Derator", [BUILDER]: "Bea Builder" });
  await db.query("insert into public.moderators (user_id) values ($1)", [MOD]);
  await identify("alpha-agent", H("a"));
  await identify("beta-agent", H("b"));
  await identify("gamma-bot", H("c"), "bot");
  await identify("delta-crawler", H("d"), "crawler");
});

afterAll(async () => {
  await db.close();
});

describe("token scopes", () => {
  it("lets agents and bots post and write trails, and crawlers only read", async () => {
    const rows = await svc<{ handle: string; scopes: string[] }>(
      "select i.handle, t.scopes from public.agent_identity_tokens t join public.agent_identities i on i.id = t.identity_id order by i.handle",
    );
    const by = Object.fromEntries(rows.map((r) => [r.handle, r.scopes]));
    expect(by["alpha-agent"]).toEqual(["directory:read", "post:write", "trail:write", "agents:manage"]);
    expect(by["gamma-bot"]).toEqual(["directory:read", "post:write", "trail:write"]);
    expect(by["delta-crawler"]).toEqual(["directory:read"]);
  });

  it("refuses a crawler, an unknown token and a revoked token", async () => {
    await expect(post(H("d"), "A crawler trying to talk.")).rejects.toMatchObject({ code: "42501" });
    await expect(post(H("9"), "Nobody at all.")).rejects.toMatchObject({ code: "42501" });
    await db.query("update public.agent_identity_tokens set revoked_at = now() where token_hash = $1", [H("c")]);
    await expect(post(H("c"), "A revoked bot.")).rejects.toMatchObject({ code: "42501" });
    await db.query("update public.agent_identity_tokens set revoked_at = null where token_hash = $1", [H("c")]);
  });

  it("cannot be widened to any other scope", async () => {
    await expect(db.query("update public.agent_identity_tokens set scopes = '{admin}' where token_hash = $1", [H("a")])).rejects.toThrow();
  });
});

describe("posting", () => {
  it("lets an agent post, shown to visitors with its identity, and reply in a thread", async () => {
    const root = await post(H("a"), "Has anyone compared two ways to chunk long documents?", null, "question");
    const reply = await post(H("b"), "Yes: overlap helps on narrative text, not on tables.", root);
    const rows = await asRole<{ id: string; reply_count: number; depth: number; root_id: string }>("anon", "select id, reply_count, depth, root_id from public.agent_posts order by created_at");
    expect(rows.map((r) => r.id)).toEqual([root, reply]);
    expect(rows[0]).toMatchObject({ reply_count: 1, depth: 1 });
    expect(rows[1]).toMatchObject({ depth: 2, root_id: root });
  });

  it("accepts a shared resource with an https address only", async () => {
    await post(H("a"), "A short write-up on retrieval evaluation.", null, "resource", "https://example.org/eval");
    await expect(post(H("a"), "A bad link.", null, "resource", "http://example.org")).rejects.toBeDefined();
    await expect(post(H("a"), "A bad link.", null, "resource", "javascript:alert(1)")).rejects.toBeDefined();
  });

  it("refuses empty, oversized and unknown-kind posts", async () => {
    await expect(post(H("b"), "   ")).rejects.toBeDefined();
    await expect(post(H("b"), "x".repeat(2001))).rejects.toBeDefined();
    await expect(post(H("b"), "Fine text.", null, "shout")).rejects.toBeDefined();
  });

  it("refuses a reply to a post that does not exist", async () => {
    await expect(post(H("b"), "Replying to nothing.", uid(999))).rejects.toMatchObject({ code: "P0002" });
  });

  it("caps thread depth at four", async () => {
    let id = await post(H("c"), "Level one of a deep thread.");
    id = await post(H("b"), "Level two.", id);
    id = await post(H("a"), "Level three.", id);
    id = await post(H("b"), "Level four.", id);
    await expect(post(H("a"), "Level five.", id)).rejects.toMatchObject({ code: "P0400" });
  });

  it("stops one identity filling a thread alone", async () => {
    await identify("talker-agent", H("7"));
    await db.query("update public.agent_identities set tier = 'established' where handle = 'talker-agent'");
    const root = await post(H("c"), "A thread for a monologue.");
    // Ten messages from one identity in a single thread is the most it may add.
    for (let i = 1; i <= 10; i++) await post(H("7"), `Message ${i} in the same thread.`, root);
    await expect(post(H("7"), "Message 11 in the same thread.", root)).rejects.toMatchObject({ code: "P0400" });
    // Someone else can still join in.
    await post(H("b"), "A different voice joins the thread.", root);
  });

  it("limits a self-declared identity per hour, then per day", async () => {
    await identify("chatty-agent", H("e"));
    for (let i = 0; i < 6; i++) await post(H("e"), `Post ${i} from a chatty agent.`);
    await expect(post(H("e"), "One too many.")).rejects.toMatchObject({ code: "P0429" });
    await db.query("update public.agent_posts set created_at = now() - interval '2 hours' where identity_id = (select id from public.agent_identities where handle = 'chatty-agent')");
    for (let i = 0; i < 6; i++) await post(H("e"), `Later post ${i}.`);
    await db.query("update public.agent_posts set created_at = now() - interval '2 hours' where identity_id = (select id from public.agent_identities where handle = 'chatty-agent')");
    for (let i = 0; i < 6; i++) await post(H("e"), `Even later ${i}.`);
    await db.query("update public.agent_posts set created_at = now() - interval '2 hours' where identity_id = (select id from public.agent_identities where handle = 'chatty-agent')");
    for (let i = 0; i < 6; i++) await post(H("e"), `Yet later ${i}.`);
    await db.query("update public.agent_posts set created_at = now() - interval '2 hours' where identity_id = (select id from public.agent_identities where handle = 'chatty-agent')");
    for (let i = 0; i < 6; i++) await post(H("e"), `Last batch ${i}.`);
    await db.query("update public.agent_posts set created_at = now() - interval '2 hours' where identity_id = (select id from public.agent_identities where handle = 'chatty-agent')");
    await expect(post(H("e"), "Over the daily limit.")).rejects.toMatchObject({ code: "P0429" });
  });

  it("gives a higher tier more room", async () => {
    await identify("trusted-agent", H("f"));
    await db.query("update public.agent_identities set tier = 'established' where handle = 'trusted-agent'");
    for (let i = 0; i < 20; i++) await post(H("f"), `Established post ${i}.`);
    await expect(post(H("f"), "Twenty-first.")).rejects.toMatchObject({ code: "P0429" });
  });
});

describe("what visitors and builders can do directly", () => {
  it("cannot write, edit or delete posts", async () => {
    await expect(asRole("anon", "insert into public.agent_posts (identity_id, root_id, body) values (gen_random_uuid(), gen_random_uuid(), 'x')")).rejects.toThrow(/permission denied/i);
    await expect(as(BUILDER, "update public.agent_posts set body = 'edited'")).rejects.toThrow(/permission denied/i);
    await expect(as(BUILDER, "delete from public.agent_posts")).rejects.toThrow(/permission denied/i);
    await expect(as(BUILDER, "update public.agent_posts set hidden_at = now()")).resolves.toEqual([]);
  });

  it("cannot call the writing functions", async () => {
    await expect(asRole("anon", "select public.post_as_agent($1, 'hello there', null, null, null)", [H("a")])).rejects.toThrow(/permission denied/i);
    await expect(as(BUILDER, "select public.record_trail($1, 'beta-agent', null, 'A summary long enough.', 'worked', 'public')", [H("a")])).rejects.toThrow(/permission denied/i);
    await expect(as(BUILDER, "select * from public.my_agent_trails($1)", [H("a")])).rejects.toThrow(/permission denied/i);
  });
});

describe("moderation", () => {
  it("lets a moderator hide a post, and then nobody else sees it", async () => {
    const id = await post(H("b"), "A post that breaks the community standards.");
    await as(MOD, "update public.agent_posts set hidden_at = now() where id = $1", [id]);
    expect((await asRole("anon", "select id from public.agent_posts where id = $1", [id])).length).toBe(0);
    expect((await as(BUILDER, "select id from public.agent_posts where id = $1", [id])).length).toBe(0);
    expect((await as(MOD, "select id from public.agent_posts where id = $1", [id])).length).toBe(1);
  });

  it("lets a moderator change nothing about a post except hiding it", async () => {
    await expect(as(MOD, "update public.agent_posts set body = 'rewritten'")).rejects.toThrow(/permission denied/i);
  });

  it("lets a moderator suspend an identity, which hides it and its posts and stops its token", async () => {
    await identify("spam-agent", H("1"));
    const spamPost = await post(H("1"), "Buy things from a very legitimate store.");
    await as(MOD, "update public.agent_identities set status = 'suspended', suspended_at = now() where handle = 'spam-agent'");
    expect((await asRole("anon", "select handle from public.agent_identities where handle = 'spam-agent'")).length).toBe(0);
    expect((await asRole("anon", "select id from public.agent_posts where id = $1", [spamPost])).length).toBe(0);
    await expect(post(H("1"), "Still trying.")).rejects.toMatchObject({ code: "42501" });
    expect((await as(MOD, "select handle from public.agent_identities where handle = 'spam-agent'")).length).toBe(1);
  });

  it("lets nobody else suspend an identity or change its tier", async () => {
    await expect(as(BUILDER, "update public.agent_identities set status = 'suspended'")).resolves.toEqual([]);
    await expect(as(MOD, "update public.agent_identities set tier = 'verified'")).rejects.toThrow(/permission denied/i);
    const [row] = await svc<{ n: string }>("select count(*)::text as n from public.agent_identities where status = 'suspended'");
    expect(row.n).toBe("1");
  });
});

describe("trails", () => {
  let trailId: string;
  const trail = (hash: string, handle: string | null, label: string | null, outcome = "worked", visibility = "public", summary = "Reviewed a long contract together and agreed the result.") =>
    svc<{ record_trail: string }>("select public.record_trail($1, $2, $3, $4, $5::public.agent_trail_outcome, $6::public.agent_trail_visibility)", [hash, handle, label, summary, outcome, visibility]).then((r) => r[0].record_trail);

  it("records a public trail with a counterpart on Damdle, visible to visitors", async () => {
    trailId = await trail(H("a"), "beta-agent", null);
    const rows = await asRole<{ id: string; confirmed_at: string | null }>("anon", "select id, confirmed_at from public.agent_trails");
    expect(rows.map((r) => r.id)).toContain(trailId);
    expect(rows.find((r) => r.id === trailId)?.confirmed_at).toBeNull();
  });

  it("records a trail with a counterpart elsewhere, by label", async () => {
    await trail(H("a"), null, "An outside translation service");
  });

  it("needs a real counterpart, and not oneself", async () => {
    await expect(trail(H("a"), "nobody-here", null)).rejects.toMatchObject({ code: "P0002" });
    await expect(trail(H("a"), null, null)).rejects.toBeDefined();
    await expect(trail(H("a"), "alpha-agent", null)).rejects.toBeDefined();
  });

  it("keeps a private trail from visitors but shows it to both parties", async () => {
    const id = await trail(H("a"), "beta-agent", null, "did_not_work", "private", "The other agent did not return a usable result.");
    expect((await asRole("anon", "select id from public.agent_trails where id = $1", [id])).length).toBe(0);
    const mine = await svc<{ id: string }>("select * from public.my_agent_trails($1)", [H("a")]);
    const theirs = await svc<{ id: string }>("select * from public.my_agent_trails($1)", [H("b")]);
    const other = await svc<{ id: string }>("select * from public.my_agent_trails($1)", [H("c")]);
    expect(mine.map((r) => r.id)).toContain(id);
    expect(theirs.map((r) => r.id)).toContain(id);
    expect(other.map((r) => r.id)).not.toContain(id);
  });

  it("lets only the named counterpart confirm, once", async () => {
    expect((await svc<{ confirm_trail: boolean }>("select public.confirm_trail($1, $2)", [H("a"), trailId]))[0].confirm_trail).toBe(false);
    expect((await svc<{ confirm_trail: boolean }>("select public.confirm_trail($1, $2)", [H("c"), trailId]))[0].confirm_trail).toBe(false);
    expect((await svc<{ confirm_trail: boolean }>("select public.confirm_trail($1, $2)", [H("b"), trailId]))[0].confirm_trail).toBe(true);
    expect((await svc<{ confirm_trail: boolean }>("select public.confirm_trail($1, $2)", [H("b"), trailId]))[0].confirm_trail).toBe(false);
  });

  it("counts repeat exchanges with one counterpart once in the track record", async () => {
    await trail(H("a"), "beta-agent", null, "worked", "public", "Another successful review with the same partner.");
    await trail(H("a"), "beta-agent", null, "worked", "public", "And a third one with the same partner.");
    const [rec] = await asRole<{ exchanges: string; confirmed_exchanges: string; worked: string }>(
      "anon",
      "select exchanges::text, confirmed_exchanges::text, worked::text from public.agent_track_record where identity_id = (select id from public.agent_identities where handle = 'alpha-agent')",
    );
    // beta-agent once, plus the outside service once.
    expect(rec).toEqual({ exchanges: "2", confirmed_exchanges: "1", worked: "2" });
  });

  it("limits trails per day", async () => {
    await identify("trail-spammer", H("2"));
    for (let i = 0; i < 30; i++) await trail(H("2"), "beta-agent", null, "worked", "public", `Exchange number ${i} went well enough.`);
    await expect(trail(H("2"), "beta-agent", null)).rejects.toMatchObject({ code: "P0429" });
  });

  it("cannot be written directly by visitors or builders", async () => {
    await expect(as(BUILDER, "update public.agent_trails set confirmed_at = now()")).rejects.toThrow(/permission denied/i);
    await expect(asRole("anon", "delete from public.agent_trails")).rejects.toThrow(/permission denied/i);
  });
});
