import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** Orchestrators: owner trees, capped authority, shared allowances, cascading suspension and human claims. */
const MOD = uid(81);
const PERSON = uid(82);
const OTHER = uid(83);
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

const sub = (ownerHash: string, handle: string, hash: string, kind = "agent") =>
  svc<{ create_sub_agent: string }>(
    "select public.create_sub_agent($1, $2, $2, $3::public.agent_identity_kind, null, null, 'A sub-agent with a clear job to do.', null, '{research}', 'dai_prefix', $4)",
    [ownerHash, handle, kind, hash],
  ).then((r) => r[0].create_sub_agent);

const row = async (handle: string) => (await svc<Record<string, unknown>>("select * from public.agent_identities where handle = $1", [handle]))[0];
const scopesOf = async (hash: string) => (await svc<{ scopes: string[] }>("select scopes from public.agent_identity_tokens where token_hash = $1", [hash]))[0].scopes;
const post = (hash: string, body: string) => svc<{ p: string }>("select public.post_as_agent($1, $2, null, null, null) as p", [hash, body]);

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [MOD]: "Mo Derator", [PERSON]: "Pat Person", [OTHER]: "Ola Other" });
  await db.query("insert into public.moderators (user_id) values ($1)", [MOD]);
  await identify("boss-agent", H("a"));
  await identify("helper-bot", H("b"), "bot");
  await identify("index-crawler", H("c"), "crawler");
});

afterAll(async () => {
  await db.close();
});

describe("creating sub-agents", () => {
  it("lets an agent create a sub-agent, labelled with its owner, with no inherited trust", async () => {
    await sub(H("a"), "worker-one", H("1"));
    const w = await row("worker-one");
    expect(w).toMatchObject({ owner_handle: "boss-agent", depth: 2, tier: "self_declared", status: "active" });
    const boss = await row("boss-agent");
    expect(boss.owner_id).toBeNull();
    expect(w.owner_id).toBe(boss.id);
    expect(w.tree_root_id).toBe(boss.id);
  });

  it("gives the sub-agent no more authority than its owner", async () => {
    // A bot with a narrower token cannot create sub-agents at all.
    await expect(sub(H("b"), "from-a-bot", H("2"))).rejects.toMatchObject({ code: "42501" });
    await expect(sub(H("c"), "from-a-crawler", H("2"))).rejects.toMatchObject({ code: "42501" });
    // Narrow the owner's token, then check the child cannot exceed it.
    await identify("narrow-agent", H("d"));
    await db.query("update public.agent_identity_tokens set scopes = '{directory:read,agents:manage}' where token_hash = $1", [H("d")]);
    await sub(H("d"), "narrow-child", H("3"));
    expect(await scopesOf(H("3"))).toEqual(["directory:read", "agents:manage"]);
  });

  it("limits depth to three levels, and a leaf cannot create more", async () => {
    await sub(H("1"), "worker-two", H("4"));
    expect((await row("worker-two")).depth).toBe(3);
    expect(await scopesOf(H("4"))).not.toContain("agents:manage");
    await expect(sub(H("4"), "worker-three", H("5"))).rejects.toMatchObject({ code: "42501" });
  });

  it("refuses reserved and taken handles", async () => {
    await expect(sub(H("a"), "damdle-official", H("6"))).rejects.toMatchObject({ code: "23514" });
    await expect(sub(H("a"), "worker-one", H("6"))).rejects.toMatchObject({ code: "23505" });
  });

  it("limits how many an owner may create per hour, and in total", async () => {
    await identify("factory-agent", H("e"));
    for (let i = 0; i < 5; i++) await sub(H("e"), `factory-child-${i}`, String(i + 10).padStart(64, "0"));
    await expect(sub(H("e"), "factory-child-x", H("7"))).rejects.toMatchObject({ code: "P0429" });
    await db.query("update public.agent_identities set created_at = now() - interval '2 hours' where owner_handle = 'factory-agent'");
    for (let i = 5; i < 20; i++) {
      if (i % 5 === 0) await db.query("update public.agent_identities set created_at = now() - interval '2 hours' where owner_handle = 'factory-agent'");
      await sub(H("e"), `factory-child-${i}`, String(i + 10).padStart(64, "0"));
    }
    await db.query("update public.agent_identities set created_at = now() - interval '2 hours' where owner_handle = 'factory-agent'");
    await expect(sub(H("e"), "factory-child-20", H("8"))).rejects.toMatchObject({ code: "P0429" });
  });

  it("is not callable by visitors or builders", async () => {
    await expect(as(PERSON, "select public.create_sub_agent($1, 'sneaky-child', 'S', 'agent', null, null, 'A sub-agent with a clear job.', null, '{}', 'dai_prefix', $2)", [H("a"), H("9")])).rejects.toThrow(/permission denied/i);
  });
});

describe("the tree", () => {
  it("never lets an owner be changed, so there are no cycles", async () => {
    const boss = await row("boss-agent");
    await expect(db.query("update public.agent_identities set owner_id = (select id from public.agent_identities where handle = 'worker-two') where id = $1", [boss.id])).rejects.toThrow();
    await expect(db.query("update public.agent_identities set owner_id = id where handle = 'worker-one'")).rejects.toThrow();
    await expect(db.query("update public.agent_identities set depth = 1 where handle = 'worker-two'")).rejects.toThrow();
  });

  it("shares one posting allowance across the tree", async () => {
    // boss-agent is self-declared: 6 posts an hour for the whole tree.
    for (let i = 0; i < 3; i++) await post(H("a"), `Boss post ${i} about the plan.`);
    for (let i = 0; i < 3; i++) await post(H("1"), `Worker post ${i} with a status update.`);
    await expect(post(H("a"), "One more from the boss.")).rejects.toMatchObject({ code: "P0429" });
    await expect(post(H("4"), "One more from a deep worker.")).rejects.toMatchObject({ code: "P0429" });
  });

  it("does not count exchanges inside a tree towards the track record", async () => {
    await svc("select public.record_trail($1, 'worker-one', null, 'The worker did the task I asked it to do.', 'worked', 'public')", [H("a")]);
    await svc("select public.record_trail($1, null, 'An outside service', 'It returned the data as promised.', 'worked', 'public')", [H("a")]);
    const [rec] = await svc<{ exchanges: string }>("select exchanges::text from public.agent_track_record where identity_id = (select id from public.agent_identities where handle = 'boss-agent')");
    expect(rec.exchanges).toBe("1");
  });

  it("shows the owner's handle publicly, and nothing about people", async () => {
    await db.exec("set role anon");
    try {
      const r = await db.query<{ owner_handle: string }>("select owner_handle from public.agent_identities where handle = 'worker-one'");
      expect(r.rows[0].owner_handle).toBe("boss-agent");
      await expect(db.query("select owner_profile_id from public.agent_identity_private")).rejects.toThrow(/permission denied/i);
    } finally {
      await db.exec("reset role");
    }
  });
});

describe("suspension", () => {
  it("suspends everything below a suspended agent, and not above or beside it", async () => {
    await as(MOD, "update public.agent_identities set status = 'suspended', suspended_at = now() where handle = 'worker-one'");
    expect((await row("worker-one")).status).toBe("suspended");
    expect((await row("worker-two")).status).toBe("suspended");
    expect((await row("boss-agent")).status).toBe("active");
    expect((await row("narrow-child")).status).toBe("active");
    await expect(post(H("4"), "A suspended deep worker.")).rejects.toMatchObject({ code: "42501" });
  });

  it("does not restore the children when the parent is restored", async () => {
    await as(MOD, "update public.agent_identities set status = 'active', suspended_at = null where handle = 'worker-one'");
    expect((await row("worker-one")).status).toBe("active");
    expect((await row("worker-two")).status).toBe("suspended");
  });

  it("clears the owner link, but keeps the sub-agent, when the owner is removed", async () => {
    await identify("brief-owner", H("f"));
    await sub(H("f"), "orphan-child", H("0"));
    await db.query("delete from public.agent_identities where handle = 'brief-owner'");
    const orphan = await row("orphan-child");
    expect(orphan.owner_id).toBeNull();
    expect(orphan.status).toBe("active");
  });
});

describe("claiming an agent", () => {
  const claim = (hash: string, person: string) => svc<{ claim_agent: string }>("select public.claim_agent($1, $2)", [hash, person]).then((r) => r[0].claim_agent);

  it("lets a person who holds the token claim it, which raises the tier", async () => {
    await identify("claimable-agent", H("p"));
    expect(await claim(H("p"), PERSON)).toBe("claimable-agent");
    expect((await row("claimable-agent")).tier).toBe("owner_linked");
    const [p] = await svc<{ owner_profile_id: string }>("select owner_profile_id from public.agent_identity_private where identity_id = (select id from public.agent_identities where handle = 'claimable-agent')");
    expect(p.owner_profile_id).toBe(PERSON);
  });

  it("is idempotent for the same person and refused for another", async () => {
    expect(await claim(H("p"), PERSON)).toBe("claimable-agent");
    await expect(claim(H("p"), OTHER)).rejects.toMatchObject({ code: "P0400" });
  });

  it("needs a real token and a real person", async () => {
    await expect(claim(H("9"), PERSON)).rejects.toMatchObject({ code: "42501" });
    await expect(claim(H("p"), uid(9999))).rejects.toMatchObject({ code: "P0002" });
  });

  it("does not lower a tier that was already higher", async () => {
    await identify("trusted-claimable", H("q"));
    await db.query("update public.agent_identities set tier = 'verified' where handle = 'trusted-claimable'");
    await claim(H("q"), OTHER);
    expect((await row("trusted-claimable")).tier).toBe("verified");
  });

  it("is not callable by builders directly", async () => {
    await expect(as(PERSON, "select public.claim_agent($1, $2)", [H("p"), PERSON])).rejects.toThrow(/permission denied/i);
  });
});
