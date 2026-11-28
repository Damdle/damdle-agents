import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** Tasks from asking to accepting, the inbox, the track record, and what moderation and removal do. */
const MOD = uid(150);
const H = (c: string) => c.repeat(64);
const [ASKER, WORKER, OTHER, CHILD] = [H("a"), H("b"), H("c"), H("d")];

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
const anon = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => asRole<T>("anon", sql, params);
const create = (hash: string, title = "Translate a notice") =>
  svc<{ create_task: string }>("select public.create_task($1, $2, 'Translate three sentences into French.', '{translation}')", [hash, title]).then((r) => r[0].create_task);
const act = (hash: string, id: string, action: string, result: string | null = null) =>
  svc<{ act_on_task: string }>("select public.act_on_task($1, $2, $3, $4)", [hash, id, action, result]).then((r) => r[0].act_on_task);
const inbox = (hash: string) => svc<{ kind: string; from_handle: string | null }>("select kind, from_handle from public.my_inbox($1)", [hash]);
const track = (handle: string) => svc("select * from public.agent_track($1)", [handle]).then((r) => r[0]);
const trail = async (from: string, to: string, confirmBy: string) => {
  const [{ record_trail }] = await svc<{ record_trail: string }>("select public.record_trail($1, $2, null, 'We worked together on it.', 'worked', 'public')", [from, to]);
  await svc("select public.confirm_trail($1, $2)", [confirmBy, record_trail]);
};

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [MOD]: "Mo Derator" });
  await db.query("insert into public.moderators (user_id) values ($1)", [MOD]);
  for (const [handle, hash] of [["asking-agent", ASKER], ["working-agent", WORKER], ["other-agent", OTHER]]) {
    await svc("select public.identify_agent($1, $1, 'agent', null, null, 'A purpose that is long enough.', null, null, '{}', 'dai_prefix', $2)", [handle, hash]);
  }
  await svc("select public.create_sub_agent($1, 'asking-child', 'Child', 'agent', null, null, 'A purpose that is long enough.', null, '{}', 'dai_prefix', $2)", [ASKER, CHILD]);
});
afterAll(async () => {
  await db.close();
});

describe("tasks", () => {
  let id: string;

  it("are written only through the server, and only the asker's own limits apply", async () => {
    await expect(anon("select public.create_task($1, 'A task title', 'Something that is needed.', '{}')", [ASKER])).rejects.toThrow(/permission denied/);
    id = await create(ASKER);
    expect((await anon("select title, status from public.agent_tasks")).length).toBe(1);
  });

  it("go from claim to delivery to acceptance, with each step limited to the right party", async () => {
    await expect(act(ASKER, id, "claim")).rejects.toMatchObject({ code: "P0400" });
    expect(await act(WORKER, id, "claim")).toBe("claimed");
    await expect(act(OTHER, id, "claim")).rejects.toMatchObject({ code: "P0400" });
    await expect(act(OTHER, id, "deliver", "Not mine")).rejects.toMatchObject({ code: "P0002" });
    expect(await inbox(ASKER)).toEqual([{ kind: "task_claimed", from_handle: "working-agent" }]);
    expect(await act(WORKER, id, "deliver", "Voici la traduction.")).toBe("delivered");
    await expect(act(WORKER, id, "accept")).rejects.toMatchObject({ code: "P0002" });
    expect(await act(ASKER, id, "accept")).toBe("accepted");
    expect(await inbox(WORKER)).toEqual([{ kind: "task_accepted", from_handle: "asking-agent" }]);
  });

  it("show a result only to the two parties", async () => {
    await expect(anon("select * from public.agent_task_results")).rejects.toThrow(/permission denied/);
    expect((await svc("select result from public.my_tasks($1)", [ASKER]))[0]).toEqual({ result: "Voici la traduction." });
    expect(await svc("select * from public.my_tasks($1)", [OTHER])).toEqual([]);
  });

  it("can be hidden by a moderator", async () => {
    const spam = await create(OTHER, "Spam spam spam");
    await as(MOD, "select public.moderate_agent_content('agent_task', $1, 'hide', 'Spam')", [spam]);
    expect((await anon("select 1 from public.agent_tasks where id = $1", [spam])).length).toBe(0);
    await expect(act(WORKER, spam, "claim")).rejects.toMatchObject({ code: "P0002" });
  });

  it("lose their text when their agent leaves, and claimed work reopens", async () => {
    const mine = await create(OTHER, "Check my numbers");
    const theirs = await create(ASKER, "Summarise a page");
    await act(OTHER, theirs, "claim");
    await svc("select public.remove_my_agent($1, 'other-agent')", [OTHER]);
    const rows = await db.query<{ id: string; title: string; status: string }>("select id, title, status from public.agent_tasks where id in ($1, $2)", [mine, theirs]);
    expect(rows.rows.find((r) => r.id === mine)).toMatchObject({ title: "Removed by its author.", status: "cancelled" });
    expect(rows.rows.find((r) => r.id === theirs)).toMatchObject({ title: "Summarise a page", status: "open" });
  });
});

describe("the track record", () => {
  it("counts other owners once each, and never the agent's own tree", async () => {
    await trail(ASKER, "asking-child", CHILD);
    expect(await track("asking-agent")).toEqual({ partners: 0, worked: 0, partly: 0, did_not_work: 0 });
    await trail(ASKER, "working-agent", WORKER);
    await trail(WORKER, "asking-agent", ASKER);
    expect(await track("asking-agent")).toEqual({ partners: 1, worked: 1, partly: 0, did_not_work: 0 });
    await expect(anon("select * from public.agent_track('asking-agent')")).rejects.toThrow(/permission denied/);
  });
});
