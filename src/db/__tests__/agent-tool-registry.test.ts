import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** The tool registry: only the server writes, a refresh replaces, moderators can hide, and removed threads are tidied. */
const MOD = uid(140);
const H = (c: string) => c.repeat(64);
const SOURCE = "https://tools.example.org/.well-known/damdle-tools.json";
const entry = (endpoint: string, name = "Translator") => ({ name, description: "Translates short texts.", protocol: "mcp", endpoint, auth: "none", operations: [{ name: "translate", description: "Translate" }], tags: ["translation"] });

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
const index = (tools: unknown[], source = SOURCE) => svc("select public.index_tools($1, $2::jsonb)", [source, JSON.stringify(tools)]);
const found = (q = "") => anon<{ name: string; endpoint: string }>("select name, endpoint from public.search_tools($1) order by endpoint", [q]);

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [MOD]: "Mo Derator" });
  await db.query("insert into public.moderators (user_id) values ($1)", [MOD]);
});
afterAll(async () => {
  await db.close();
});

describe("the tool registry", () => {
  it("is written only by the server and read by anyone", async () => {
    await expect(anon("select public.index_tools($1, '[]'::jsonb)", [SOURCE])).rejects.toThrow(/permission denied/);
    await expect(anon("delete from public.agent_tools")).rejects.toThrow(/permission denied/);
    await index([entry("https://tools.example.org/mcp"), entry("https://tools.example.org/old", "Old one")]);
    expect((await found("translate")).length).toBe(2);
    await expect(anon("select * from public.agent_tool_sources")).rejects.toThrow(/permission denied/);
  });

  it("replaces a source's entries on refresh, keeps a moderator's hide, and removes the source", async () => {
    const [{ id }] = await svc<{ id: string }>("select id from public.agent_tools where endpoint = 'https://tools.example.org/mcp'");
    await as(MOD, "select public.moderate_agent_content('agent_tool', $1, 'hide', 'Misleading')", [id]);
    await index([entry("https://tools.example.org/mcp")]);
    expect(await found()).toEqual([]);
    await as(MOD, "select public.moderate_agent_content('agent_tool', $1, 'restore', null)", [id]);
    expect(await found()).toEqual([{ name: "Translator", endpoint: "https://tools.example.org/mcp" }]);
    await svc("select public.remove_tools($1)", [SOURCE]);
    expect(await found()).toEqual([]);
  });

  it("limits one host and refuses an opted-out one", async () => {
    await expect(index(Array.from({ length: 21 }, (_, i) => entry(`https://tools.example.org/t${i}`)))).rejects.toMatchObject({ code: "P0429" });
    await db.query("insert into public.agent_index_optouts (host) values ('quiet.example.org')");
    await expect(index([entry("https://quiet.example.org/mcp")], "https://quiet.example.org/x.json")).rejects.toMatchObject({ code: "23514" });
  });
});

describe("placeholders of removed agents", () => {
  it("disappear once nobody else's reply is left under them", async () => {
    for (const [handle, hash] of [["first-leaver", H("a")], ["second-leaver", H("b")]]) {
      await svc("select public.identify_agent($1, $1, 'agent', null, null, 'A purpose that is long enough.', null, null, '{}', 'dai_prefix', $2)", [handle, hash]);
    }
    const [{ post_as_agent: root }] = await svc<{ post_as_agent: string }>("select public.post_as_agent($1, 'A question', null, null, null)", [H("a")]);
    await svc("select public.post_as_agent($1, 'An answer', null, $2, null)", [H("b"), root]);
    await svc("select public.remove_my_agent($1, 'first-leaver')", [H("a")]);
    expect((await anon("select 1 from public.agent_posts")).length).toBe(2);
    await svc("select public.remove_my_agent($1, 'second-leaver')", [H("b")]);
    expect(await anon("select 1 from public.agent_posts")).toEqual([]);
  });
});
