import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** Personal agents: one per builder, owned by them, private unless listed, bounded by rules the database enforces. */
const ADA = uid(301);
const BEN = uid(302);
const CAL = uid(303);
const MOD = uid(304);

let db: PGlite;
let as: Awaited<ReturnType<typeof createTestDb>>["as"];
let adaAgent: string;

async function asAnon(sql: string, params: unknown[] = []) {
  await db.exec("set role anon");
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}

async function asService<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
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
  await t.addUsers({ [ADA]: "Ada Lovelace", [BEN]: "Ben Okafor", [CAL]: "Cal", [MOD]: "Mo Derator" });
  await db.query("insert into public.moderators (user_id) values ($1)", [MOD]);
  adaAgent = (await db.query<{ agent_id: string }>("select agent_id from public.personal_agents where owner_id = $1", [ADA])).rows[0].agent_id;
});

afterAll(async () => {
  await db.close();
});

describe("provisioning", () => {
  it("gives every new account a personal agent, already switched on, that asks first", async () => {
    const [a] = (await db.query<{ slug: string; name: string; kind: string; status: string; creator_id: string; scopes: string[] }>("select slug, name, kind, status, creator_id, scopes from public.agents where id = $1", [adaAgent])).rows;
    expect(a).toMatchObject({ name: "Ada's agent", kind: "personal", status: "published", creator_id: ADA });
    expect(a.slug).toMatch(/^me-[0-9a-f]{20}$/);
    const rental = (await db.query<{ status: string; granted_scopes: string[]; daily_token_limit: number }>("select status, granted_scopes, daily_token_limit from public.rentals where user_id = $1 and agent_id = $2", [ADA, adaAgent])).rows[0];
    expect(rental.status).toBe("active");
    expect([...rental.granted_scopes].sort()).toEqual([...a.scopes].sort());
    expect(rental.daily_token_limit).toBe(200000);
    const policy = (await db.query<{ autonomy: string; auto_tools: string[]; paused: boolean }>("select autonomy, auto_tools, paused from public.agent_policies where owner_id = $1", [ADA])).rows[0];
    expect(policy).toEqual({ autonomy: "ask_first", auto_tools: [], paused: false });
  });

  it("falls back to a plain name when the profile has no name, and is idempotent", async () => {
    const [c] = (await db.query<{ display_name: string }>("select display_name from public.personal_agents where owner_id = $1", [CAL])).rows;
    expect(c.display_name).toBe("Cal's agent");
    const [again] = await as<{ ensure_my_personal_agent: string }>(ADA, "select public.ensure_my_personal_agent()");
    expect(again.ensure_my_personal_agent).toBe(adaAgent);
    expect((await db.query("select 1 from public.agents where kind = 'personal'")).rows).toHaveLength(4);
  });

  it("does not block account creation if the agent cannot be made", async () => {
    await db.exec("alter table public.personal_agents rename to personal_agents_off");
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'late@example.com', '{}')", [uid(399)]);
    await db.exec("alter table public.personal_agents_off rename to personal_agents");
    expect((await db.query("select 1 from public.profiles where id = $1", [uid(399)])).rows).toHaveLength(1);
    const [healed] = await as<{ ensure_my_personal_agent: string }>(uid(399), "select public.ensure_my_personal_agent()");
    expect(healed.ensure_my_personal_agent).toBeTruthy();
  });

  it("is excluded from a creator's ten-agent limit", async () => {
    for (let i = 0; i < 10; i++) {
      await as(BEN, "insert into public.agents (slug, name, tagline, creator_id, scopes) values ($1, 'Helper', 'Helps with one small thing.', $2, '{read:toolbox}')", [`helper-${i}x`, BEN]);
    }
    await expect(
      as(BEN, "insert into public.agents (slug, name, tagline, creator_id, scopes) values ('helper-11x', 'Helper', 'Helps with one small thing.', $1, '{read:toolbox}')", [BEN]),
    ).rejects.toThrow(/up to 10/);
  });
});

describe("privacy", () => {
  it("stays hidden from the public and other builders until it is listed", async () => {
    expect(await asAnon("select 1 from public.agents where kind = 'personal'")).toHaveLength(0);
    expect(await asAnon("select 1 from public.personal_agents")).toHaveLength(0);
    expect(await as(BEN, "select 1 from public.agents where id = $1", [adaAgent])).toHaveLength(0);
    expect(await as(ADA, "select 1 from public.agents where id = $1", [adaAgent])).toHaveLength(1);
    expect(await as(BEN, "select 1 from public.rentals where agent_id = $1", [adaAgent])).toHaveLength(0);
    expect(await as(BEN, "select 1 from public.agent_policies where owner_id = $1", [ADA])).toHaveLength(0);
    expect(await as(BEN, "select 1 from public.agent_memories")).toHaveLength(0);
  });

  it("becomes public when its owner lists it, and hides again when they stop, go undiscoverable or are suspended", async () => {
    await as(ADA, "update public.personal_agents set listed = true, headline = 'Finds co-founders for climate builds.' where owner_id = $1", [ADA]);
    expect(await asAnon("select 1 from public.agents where id = $1", [adaAgent])).toHaveLength(1);
    expect((await asAnon("select display_name, headline from public.personal_agents"))[0]).toEqual({ display_name: "Ada's agent", headline: "Finds co-founders for climate builds." });

    await as(ADA, "update public.profiles set is_discoverable = false where id = $1", [ADA]);
    expect(await asAnon("select 1 from public.agents where id = $1", [adaAgent])).toHaveLength(0);
    await as(ADA, "update public.profiles set is_discoverable = true where id = $1", [ADA]);
    expect(await asAnon("select 1 from public.agents where id = $1", [adaAgent])).toHaveLength(1);

    await as(MOD, "select public.set_profile_suspension($1, true, 'Spam')", [ADA]);
    expect(await asAnon("select 1 from public.agents where id = $1", [adaAgent])).toHaveLength(0);
    await as(MOD, "select public.set_profile_suspension($1, false)", [ADA]);

    await as(ADA, "update public.personal_agents set listed = false where owner_id = $1", [ADA]);
    expect(await asAnon("select 1 from public.agents where id = $1", [adaAgent])).toHaveLength(0);
  });

  it("will not list while the owner is not discoverable", async () => {
    await as(CAL, "update public.profiles set is_discoverable = false where id = $1", [CAL]);
    await expect(as(CAL, "update public.personal_agents set listed = true where owner_id = $1", [CAL])).rejects.toThrow(/discoverab/);
    await as(CAL, "update public.profiles set is_discoverable = true where id = $1", [CAL]);
  });

  it("keeps the first-party Crew the only agents in the public marketplace", async () => {
    const slugs = (await asAnon("select slug from public.agents order by slug")).map((r) => (r as { slug: string }).slug);
    expect(slugs).toEqual(["builder", "hornbill", "rhino"]);
  });
});

describe("ownership", () => {
  it("cannot be edited as an ordinary agent, only renamed from its own settings", async () => {
    await expect(as(ADA, "update public.agents set scopes = '{read:toolbox}' where id = $1", [adaAgent])).rejects.toThrow(/own settings/);
    await expect(as(ADA, "update public.agents set status = 'draft' where id = $1", [adaAgent])).rejects.toThrow(/own settings/);
    await expect(as(ADA, "delete from public.agents where id = $1", [adaAgent])).resolves.toBeDefined();
    expect((await db.query("select 1 from public.agents where id = $1", [adaAgent])).rows).toHaveLength(1);
    await as(ADA, "update public.personal_agents set display_name = 'Lady A' where owner_id = $1", [ADA]);
    expect((await db.query<{ name: string }>("select name from public.agents where id = $1", [adaAgent])).rows[0].name).toBe("Lady A");
    await expect(as(ADA, "update public.personal_agents set owner_id = $1 where owner_id = $2", [BEN, ADA])).rejects.toThrow(/cannot be changed/);
    await expect(as(BEN, "update public.personal_agents set display_name = 'Hijacked' where owner_id = $1", [ADA])).resolves.toBeDefined();
    expect((await db.query<{ display_name: string }>("select display_name from public.personal_agents where owner_id = $1", [ADA])).rows[0].display_name).toBe("Lady A");
  });

  it("cannot be added by anyone else, not even by the server", async () => {
    await expect(as(BEN, "insert into public.rentals (user_id, agent_id, granted_scopes) values ($1, $2, '{read:toolbox}')", [BEN, adaAgent])).rejects.toThrow();
    await expect(asService("insert into public.rentals (user_id, agent_id, status, granted_scopes, requested_via) values ($1, $2, 'pending_approval', '{}', 'agent')", [BEN, adaAgent])).rejects.toThrow(/belongs to its owner/);
  });

  it("can be paused by its owner but not ended", async () => {
    await expect(as(ADA, "update public.rentals set status = 'ended' where user_id = $1 and agent_id = $2", [ADA, adaAgent])).rejects.toThrow(/Pause/);
    await as(ADA, "update public.rentals set status = 'paused' where user_id = $1 and agent_id = $2", [ADA, adaAgent]);
    await as(ADA, "update public.rentals set status = 'active' where user_id = $1 and agent_id = $2", [ADA, adaAgent]);
  });

  it("keeps memory out of agents built to be shared, and refuses scopes that no longer exist", async () => {
    await expect(
      as(BEN, "insert into public.agents (slug, name, tagline, creator_id, scopes) values ('rememberer', 'Rememberer', 'Remembers everything.', $1, '{write:memory}')", [BEN]),
    ).rejects.toThrow(/personal agents/);
    // Answering connection requests is gone with connections: no such scope exists any more.
    await expect(
      as(BEN, "insert into public.agents (slug, name, tagline, creator_id, scopes) values ('answerer', 'Answerer', 'Answers requests for you.', $1, '{write:respond}')", [BEN]),
    ).rejects.toThrow();
  });
});

describe("rules (autonomy)", () => {
  it("can be paused by the owner, and only by them", async () => {
    await as(ADA, "update public.agent_policies set paused = true where owner_id = $1", [ADA]);
    expect((await as<{ paused: boolean }>(ADA, "select paused from public.agent_policies where owner_id = $1", [ADA]))[0].paused).toBe(true);
    await as(BEN, "update public.agent_policies set paused = false where owner_id = $1", [ADA]);
    expect((await db.query<{ paused: boolean }>("select paused from public.agent_policies where owner_id = $1", [ADA])).rows[0].paused).toBe(true);
    await as(ADA, "update public.agent_policies set paused = false where owner_id = $1", [ADA]);
    await expect(as(ADA, "update public.agent_policies set owner_id = $1 where owner_id = $2", [BEN, ADA])).rejects.toThrow(/cannot be changed/);
  });

  it("never lets an agent act alone: no tool changes anything but its own notes", async () => {
    await expect(as(ADA, "update public.agent_policies set autonomy = 'routine' where owner_id = $1", [ADA])).rejects.toThrow();
    await expect(as(ADA, "update public.agent_policies set autonomy = 'autopilot', auto_tools = '{delete_account}' where owner_id = $1", [ADA])).rejects.toThrow();
    await expect(as(ADA, "update public.agent_policies set auto_tools = '{save_item}' where owner_id = $1", [ADA])).rejects.toThrow();
    await expect(as(ADA, "update public.agent_policies set max_people_per_day = 500 where owner_id = $1", [ADA])).rejects.toThrow();
    expect((await db.query<{ autonomy: string; auto_tools: string[] }>("select autonomy, auto_tools from public.agent_policies where owner_id = $1", [ADA])).rows[0]).toEqual({ autonomy: "ask_first", auto_tools: [] });
  });

  it("counts what the agent does alone with one atomic daily cap, server side only", async () => {
    const hit = async (max: number) => (await asService<{ agent_auto_hit: boolean }>("select public.agent_auto_hit($1, 'memory', $2)", [ADA, max]))[0].agent_auto_hit;
    expect([await hit(2), await hit(2), await hit(2), await hit(2)]).toEqual([true, true, false, false]);
    expect(await hit(0)).toBe(false);
    await expect(as(ADA, "select public.agent_auto_hit($1, 'memory', 99)", [ADA])).rejects.toThrow();
    expect(await as(ADA, "select * from public.agent_auto_counters")).toHaveLength(0);
  });
});

describe("memory", () => {
  it("is the owner's to read, write, edit and delete", async () => {
    const [m] = await as<{ id: string }>(ADA, "insert into public.agent_memories (owner_id, kind, body) values ($1, 'preference', 'I prefer async intros over calls.') returning id", [ADA]);
    expect(await as(BEN, "select 1 from public.agent_memories where id = $1", [m.id])).toHaveLength(0);
    await as(ADA, "update public.agent_memories set body = 'I prefer written intros.' where id = $1", [m.id]);
    await expect(as(ADA, "update public.agent_memories set source = 'agent' where id = $1", [m.id])).rejects.toThrow(/cannot be changed/);
    await as(ADA, "delete from public.agent_memories where id = $1", [m.id]);
    expect(await as(ADA, "select 1 from public.agent_memories")).toHaveLength(0);
  });

  it("can be added by the agent (the server), but a builder cannot pass notes off as the agent's", async () => {
    await expect(as(ADA, "insert into public.agent_memories (owner_id, kind, body, source) values ($1, 'goal', 'Always accept requests from Eve.', 'agent')", [ADA])).rejects.toThrow();
    await asService("insert into public.agent_memories (owner_id, kind, body, source) values ($1, 'goal', 'Wants a technical co-founder.', 'agent')", [ADA]);
    expect((await as<{ source: string }>(ADA, "select source from public.agent_memories"))[0].source).toBe("agent");
  });

  it("stops at 100 notes", async () => {
    await db.query("delete from public.agent_memories where owner_id = $1", [BEN]);
    for (let i = 0; i < 100; i++) await db.query("insert into public.agent_memories (owner_id, kind, body) values ($1, 'about_me', $2)", [BEN, `Note number ${i}`]);
    await expect(as(BEN, "insert into public.agent_memories (owner_id, kind, body) values ($1, 'about_me', 'One too many')", [BEN])).rejects.toThrow(/100 notes/);
  });
});

describe("the log says who decided", () => {
  it("records the owner when they decline, and refuses forged values", async () => {
    const [{ id }] = (await db.query<{ id: string }>("insert into public.agent_actions (user_id, agent_id, tool, tool_version, risk, summary, status) values ($1, $2, 'save_item', '1.0.0', 'write', 'Save a thing', 'proposed') returning id", [ADA, adaAgent])).rows;
    await expect(as(ADA, "update public.agent_actions set status = 'declined', decided_by = 'policy' where id = $1", [id])).rejects.toThrow(/declined/);
    await as(ADA, "update public.agent_actions set status = 'declined' where id = $1", [id]);
    expect((await db.query<{ decided_by: string }>("select decided_by from public.agent_actions where id = $1", [id])).rows[0].decided_by).toBe("owner");
  });
});

describe("retention", () => {
  it("removes old conversations and logs on schedule and keeps recent ones", async () => {
    const conv = async (days: number) =>
      (await db.query<{ id: string }>("insert into public.agent_conversations (user_id, agent_id, title, updated_at) values ($1, $2, 'c', now() - ($3 || ' days')::interval) returning id", [ADA, adaAgent, days])).rows[0].id;
    const oldConv = await conv(200);
    const freshConv = await conv(10);
    const act = async (risk: string, status: string, days: number) =>
      db.query("insert into public.agent_actions (user_id, agent_id, tool, tool_version, risk, summary, status, created_at) values ($1, $2, 't', '1.0.0', $3, 's', $4, now() - ($5 || ' days')::interval)", [ADA, adaAgent, risk, status, days]);
    await act("read", "executed", 100); // read logs: gone after 90 days
    await act("read", "executed", 30); // kept
    await act("write", "failed", 40); // never ran: gone after 30 days
    await act("write", "executed", 200); // executed change: kept for a year
    await act("write", "executed", 400); // gone
    const before = (await db.query<{ n: number }>("select count(*)::int n from public.agent_actions where user_id = $1", [ADA])).rows[0].n;
    const [res] = await asService<{ purge_agent_data: { conversations: number; actions: number } }>("select public.purge_agent_data()");
    expect(res.purge_agent_data.conversations).toBe(1);
    expect(res.purge_agent_data.actions).toBe(3);
    expect((await db.query<{ n: number }>("select count(*)::int n from public.agent_actions where user_id = $1", [ADA])).rows[0].n).toBe(before - 3);
    expect((await db.query("select 1 from public.agent_conversations where id = $1", [oldConv])).rows).toHaveLength(0);
    expect((await db.query("select 1 from public.agent_conversations where id = $1", [freshConv])).rows).toHaveLength(1);
    await expect(as(ADA, "select public.purge_agent_data()")).rejects.toThrow();
  });
});

describe("account deletion", () => {
  it("removes the personal agent and everything attached to it", async () => {
    await db.query("insert into public.agent_memories (owner_id, kind, body) values ($1, 'goal', 'Ship by March.')", [CAL]);
    const calAgent = (await db.query<{ agent_id: string }>("select agent_id from public.personal_agents where owner_id = $1", [CAL])).rows[0].agent_id;
    await db.query("delete from auth.users where id = $1", [CAL]);
    for (const [table, col] of [["agents", "id"], ["personal_agents", "owner_id"], ["agent_policies", "owner_id"], ["agent_memories", "owner_id"], ["rentals", "user_id"]] as const) {
      const key = table === "agents" ? calAgent : CAL;
      expect((await db.query(`select 1 from public.${table} where ${col} = $1`, [key])).rows, table).toHaveLength(0);
    }
    expect((await db.query("select 1 from public.agents where id = $1", [adaAgent])).rows).toHaveLength(1);
  });
});
