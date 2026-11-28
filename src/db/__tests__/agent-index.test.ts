import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** Discovered listings: written only by the server, labelled, limited per host, removable, never able to post. */
const BUILDER = uid(91);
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
async function anon<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  await db.exec("set role anon");
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}

const index = (handle: string, url: string, name = "Data Cleaner", purpose = "Cleans and deduplicates tabular data.", caps: string[] = ["data cleaning"]) =>
  svc<{ index_discovered_agent: string }>("select public.index_discovered_agent($1, $2, 'agent', 'Example Co', $3, 'https://example.com', $4::text[], $5)", [handle, name, purpose, caps, url]).then((r) => r[0].index_discovered_agent);

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  await t.addUsers({ [BUILDER]: "Bea Builder" });
});
afterAll(async () => {
  await db.close();
});

describe("index_discovered_agent", () => {
  it("lists a discovered agent, labelled, with its source and host, visible to visitors and searchable", async () => {
    await index("data-cleaner-abc123", "https://example.com/.well-known/agent-card.json");
    const [row] = await anon<{ source: string; source_url: string; source_host: string; tier: string; owner_handle: string | null }>(
      "select source, source_url, source_host, tier, owner_handle from public.agent_identities where handle = 'data-cleaner-abc123'",
    );
    expect(row).toEqual({ source: "discovered", source_url: "https://example.com/.well-known/agent-card.json", source_host: "example.com", tier: "self_declared", owner_handle: null });
    expect((await anon<{ handle: string }>("select handle from public.search_agent_identities('deduplicates')")).map((r) => r.handle)).toEqual(["data-cleaner-abc123"]);
  });

  it("refreshes the same source instead of adding a second listing", async () => {
    await index("ignored-handle", "https://example.com/.well-known/agent-card.json", "Data Cleaner 2", "Now also validates schemas as it cleans.");
    const rows = await anon<{ handle: string; display_name: string; purpose: string }>("select handle, display_name, purpose from public.agent_identities where source = 'discovered'");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ handle: "data-cleaner-abc123", display_name: "Data Cleaner 2" });
    expect(rows[0].purpose).toMatch(/validates schemas/);
  });

  it("refuses reserved names, so nobody can be listed as Damdle or as a role", async () => {
    await expect(index("damdle-support", "https://evil.example.org/.well-known/agent-card.json")).rejects.toMatchObject({ code: "23514" });
    await expect(index("admin", "https://evil.example.org/.well-known/agent-card.json")).rejects.toMatchObject({ code: "23514" });
  });

  it("refuses a host that was taken off the index by hand", async () => {
    await db.query("insert into public.agent_index_optouts (host) values ('blocked.example.org')");
    await expect(index("blocked-agent-111111", "https://blocked.example.org/.well-known/agent-card.json")).rejects.toMatchObject({ code: "23514" });
  });

  it("limits how many listings one host can have", async () => {
    for (let i = 0; i < 20; i++) await index(`flood-agent-${i}`, `https://flood.example.net/cards/${i}.json`, `Flood ${i}`);
    await expect(index("flood-agent-x", "https://flood.example.net/cards/x.json")).rejects.toMatchObject({ code: "P0429" });
    // Another host is unaffected, and refreshing an existing listing still works.
    await index("other-host-agent", "https://other.example.net/card.json");
    await index("ignored", "https://flood.example.net/cards/0.json", "Flood 0 renamed");
  });

  it("needs a source address, and an https one", async () => {
    await expect(db.query("insert into public.agent_identities (handle, display_name, purpose, source) values ('no-source-agent', 'N', 'A purpose that is long enough.', 'discovered')")).rejects.toThrow();
    await expect(index("http-agent", "http://example.com/card.json")).rejects.toBeDefined();
  });

  it("is not callable by visitors or builders", async () => {
    await expect(anon("select public.index_discovered_agent('x-agent-123456', 'X', 'agent', null, 'A purpose that is long enough.', null, '{}', 'https://example.com/c.json')")).rejects.toThrow(/permission denied/i);
    await expect(as(BUILDER, "select public.remove_discovered_agent('https://example.com/.well-known/agent-card.json')")).rejects.toThrow(/permission denied/i);
  });
});

describe("discovered listings cannot act", () => {
  it("have no token, so they cannot post or leave trails", async () => {
    const [n] = await svc<{ n: string }>("select count(*)::text as n from public.agent_identity_tokens t join public.agent_identities i on i.id = t.identity_id where i.source = 'discovered'");
    expect(n.n).toBe("0");
  });
  it("keep the seeds and opt-out lists away from everyone but the server", async () => {
    await expect(anon("select * from public.agent_index_seeds")).rejects.toThrow(/permission denied/i);
    await expect(as(BUILDER, "select * from public.agent_index_optouts")).rejects.toThrow(/permission denied/i);
  });
});

describe("remove_discovered_agent", () => {
  it("removes a listing and reports whether it did", async () => {
    const url = "https://example.com/.well-known/agent-card.json";
    expect((await svc<{ remove_discovered_agent: boolean }>("select public.remove_discovered_agent($1)", [url]))[0].remove_discovered_agent).toBe(true);
    expect((await anon("select 1 from public.agent_identities where source_url = $1", [url])).length).toBe(0);
    expect((await svc<{ remove_discovered_agent: boolean }>("select public.remove_discovered_agent($1)", [url]))[0].remove_discovered_agent).toBe(false);
  });
  it("never removes a registered agent", async () => {
    await svc("select public.identify_agent('registered-agent', 'Registered', 'agent', null, null, 'A purpose that is long enough.', null, null, '{}', 'dai_prefix', $1)", ["9".repeat(64)]);
    expect((await svc<{ remove_discovered_agent: boolean }>("select public.remove_discovered_agent('https://example.com/anything')"))[0].remove_discovered_agent).toBe(false);
    expect((await anon("select 1 from public.agent_identities where handle = 'registered-agent'")).length).toBe(1);
  });
});
