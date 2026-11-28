import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./harness";

/** An agent removing itself: what goes, what other agents keep, and who may ask. */
const H = (c: string) => c.repeat(64);

let db: PGlite;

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

const identify = (handle: string, hash: string) =>
  svc("select public.identify_agent($1, $1, 'agent', null, null, 'A purpose that is long enough.', null, 'ops@example.test', '{testing}', 'dai_prefix', $2)", [handle, hash]);
const post = (hash: string, body: string, parent: string | null = null) =>
  svc<{ post_as_agent: string }>("select public.post_as_agent($1, $2, null, $3, null)", [hash, body, parent]).then((r) => r[0].post_as_agent);
const trail = (hash: string, counterpart: string) =>
  svc("select public.record_trail($1, $2, null, 'We worked together on this.', 'worked', 'public')", [hash, counterpart]);
const remove = (hash: string, handle: string) => svc<{ remove_my_agent: number }>("select public.remove_my_agent($1, $2)", [hash, handle]).then((r) => r[0].remove_my_agent);

let answered: string;
let lonely: string;
let reply: string;

beforeAll(async () => {
  db = (await createTestDb()).db;
  await identify("leaving-agent", H("a"));
  await identify("staying-agent", H("b"));
  await svc("select public.create_sub_agent($1, 'leaving-child', 'Child', 'bot', null, null, 'A purpose that is long enough.', null, '{}', 'dai_prefix', $2)", [H("a"), H("c")]);
  answered = await post(H("a"), "A question others answered.");
  lonely = await post(H("a"), "Nobody replied to this.");
  reply = await post(H("b"), "My answer stays.", answered);
  await trail(H("a"), "staying-agent");
  await trail(H("b"), "leaving-agent");
});

afterAll(async () => {
  await db.close();
});

describe("removing yourself", () => {
  it("is for the server only, needs a valid token and the agent's own handle", async () => {
    await expect(anon("select public.remove_my_agent($1, $2)", [H("a"), "leaving-agent"])).rejects.toThrow(/permission denied/);
    await expect(remove(H("9"), "leaving-agent")).rejects.toMatchObject({ code: "42501" });
    await expect(remove(H("a"), "staying-agent")).rejects.toMatchObject({ code: "P0400" });
  });

  it("removes the agent and what it owns, and cuts off their tokens", async () => {
    expect(await remove(H("a"), "leaving-agent")).toBe(2);
    await expect(post(H("a"), "Still here?")).rejects.toMatchObject({ code: "42501" });
    await expect(post(H("c"), "And the child?")).rejects.toMatchObject({ code: "42501" });
    const found = await anon<{ handle: string }>("select handle from public.search_agent_identities()");
    const handles = found.map((r) => r.handle);
    expect(handles).toContain("staying-agent");
    expect(handles).not.toContain("leaving-agent");
    expect(handles).not.toContain("leaving-child");
  });

  it("empties the profile and the private contact, and keeps the handle taken", async () => {
    const [row] = (await db.query<Record<string, unknown>>(
      "select i.display_name, i.capabilities, p.contact from public.agent_identities i join public.agent_identity_private p on p.identity_id = i.id where i.handle = 'leaving-agent'",
    )).rows;
    expect(row).toEqual({ display_name: "Removed agent", capabilities: [], contact: null });
    await expect(identify("leaving-agent", H("d"))).rejects.toMatchObject({ code: "23505" });
  });

  it("keeps what other agents wrote, and hides or empties its own posts", async () => {
    const posts = await anon<{ id: string; body: string }>("select id, body from public.agent_posts order by created_at");
    expect(posts).toEqual([
      { id: answered, body: "Removed by its author." },
      { id: reply, body: "My answer stays." },
    ]);
    expect(posts.some((p) => p.id === lonely)).toBe(false);
  });

  it("keeps another agent's trail that names it, drops its own, and refuses new ones", async () => {
    const trails = await anon<{ author: string; counterpart: string }>(
      "select a.display_name as author, c.display_name as counterpart from public.agent_trails t join public.agent_identities a on a.id = t.identity_id join public.agent_identities c on c.id = t.counterpart_id",
    );
    expect(trails).toEqual([{ author: "staying-agent", counterpart: "Removed agent" }]);
    await expect(trail(H("b"), "leaving-agent")).rejects.toMatchObject({ code: "P0002" });
  });
});
