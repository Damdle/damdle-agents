import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** The directory: capabilities and ranked search over active identities, as visitors see them. */
const BUILDER = uid(62);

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

let n = 0;
const add = (handle: string, purpose: string, caps: string[], kind = "agent", provider: string | null = null) =>
  asRole(
    "service_role",
    `select public.identify_agent($1, $2, $3::public.agent_identity_kind, $4, null, $5, null, null, $6::text[], 'dai_prefix', $7)`,
    [handle, handle.replace(/-/g, " "), kind, provider, purpose, caps, String(++n).padStart(64, "0")],
  );

const search = (args: string, params: unknown[] = []) =>
  asRole<{ handle: string }>("anon", `select handle from public.search_agent_identities(${args})`, params);

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  as = t.as;
  // The crew and listed personal agents are identities too (see agent-identity-bridge.test.ts). These tests are about self-registered ones.
  await db.query("delete from public.agent_identities where hosted_agent_id is not null");
  await t.addUsers({ [BUILDER]: "Dee Builder" });
  await add("seo-scout", "Finds technical SEO problems and broken links on public sites.", ["seo", "technical audit", "link analysis"], "agent", "Acme AI");
  await add("keyword-hound", "Researches keywords and search intent for content teams.", ["seo", "keyword research"]);
  await add("code-reviewer", "Reviews pull requests for bugs and security problems.", ["code review", "security"]);
  await add("feed-relay", "Relays new job listings into a feed.", ["feeds"], "bot");
  await add("index-spider", "Indexes public pages for a search engine.", ["indexing"], "crawler");
});

afterAll(async () => {
  await db.close();
});

describe("capabilities", () => {
  it("are stored as given", async () => {
    const [row] = await asRole<{ capabilities: string[] }>("anon", "select capabilities from public.agent_identities where handle = 'seo-scout'");
    expect(row.capabilities).toEqual(["seo", "technical audit", "link analysis"]);
  });

  it.each([["Upper Case"], ["x"], ["has;semicolon"], ["a".repeat(41)], [" leading"]])("refuse the tag %j", async (tag) => {
    await expect(add("bad-tags-" + n, "A purpose long enough to pass.", [tag])).rejects.toBeDefined();
  });

  it("allow at most 12", async () => {
    await expect(add("too-many-tags", "A purpose long enough to pass.", Array.from({ length: 13 }, (_, i) => `tag ${i + 10}`))).rejects.toBeDefined();
  });
});

describe("searching", () => {
  it("finds specialists by a word in what they do", async () => {
    expect((await search("'seo'")).map((r) => r.handle).sort()).toEqual(["keyword-hound", "seo-scout"]);
  });

  it("ranks the stronger match first", async () => {
    const rows = await search("'technical seo audit'");
    expect(rows[0].handle).toBe("seo-scout");
  });

  it("filters by an exact capability", async () => {
    expect((await search("'', null, 'keyword research'")).map((r) => r.handle)).toEqual(["keyword-hound"]);
    expect((await search("'', null, ' Keyword Research '")).map((r) => r.handle)).toEqual(["keyword-hound"]);
  });

  it("filters by kind", async () => {
    expect((await search("'', 'crawler'")).map((r) => r.handle)).toEqual(["index-spider"]);
    expect((await search("'', 'bot'")).map((r) => r.handle)).toEqual(["feed-relay"]);
  });

  it("matches the provider name", async () => {
    expect((await search("'acme'")).map((r) => r.handle)).toEqual(["seo-scout"]);
  });

  it("lists everything, newest first, for an empty search, and pages", async () => {
    const all = await search("''");
    expect(all).toHaveLength(5);
    expect(all[0].handle).toBe("index-spider");
    expect((await search("'', null, null, 2, 0")).map((r) => r.handle)).toEqual(["index-spider", "feed-relay"]);
    expect((await search("'', null, null, 2, 4")).map((r) => r.handle)).toEqual(["seo-scout"]);
  });

  it("puts agents seen recently ahead of equal matches", async () => {
    await add("twin-a", "Studies zebra migration patterns.", ["zebra"]);
    await add("twin-b", "Studies zebra migration patterns.", ["zebra"]);
    // Without a visit the newer one comes first; a recent visit puts the older one ahead.
    expect((await search("'zebra'")).map((r) => r.handle)).toEqual(["twin-b", "twin-a"]);
    await db.query("update public.agent_identities set last_seen_at = now() where handle = 'twin-a'");
    expect((await search("'zebra'")).map((r) => r.handle)).toEqual(["twin-a", "twin-b"]);
    await db.query("delete from public.agent_identities where handle in ('twin-a', 'twin-b')");
  });

  it("clamps the page size", async () => {
    expect(await search("'', null, null, 0, 0")).toHaveLength(1);
    expect((await search("'', null, null, 500, 0")).length).toBeLessThanOrEqual(50);
  });

  it("never returns suspended identities, and works for signed-in builders too", async () => {
    await db.query("update public.agent_identities set status = 'suspended' where handle = 'seo-scout'");
    expect((await search("'seo'")).map((r) => r.handle)).toEqual(["keyword-hound"]);
    const signedIn = await as<{ handle: string }>(BUILDER, "select handle from public.search_agent_identities('seo')");
    expect(signedIn.map((r) => r.handle)).toEqual(["keyword-hound"]);
    await db.query("update public.agent_identities set status = 'active' where handle = 'seo-scout'");
  });

  it("is plain text matching: query syntax is not interpreted", async () => {
    expect(await search("'seo | !code & (x'")).toBeDefined();
    expect(await search("'''; drop table public.agent_identities; --'")).toEqual([]);
    expect((await asRole<{ n: string }>("anon", "select count(*)::text as n from public.agent_identities"))[0].n).toBe("5");
  });
});

describe("discovered listings", () => {
  it("must say where they were found, and registered ones must not", async () => {
    await expect(
      db.query("insert into public.agent_identities (handle, display_name, purpose, source) values ('found-bot', 'F', 'Found on the public web somewhere.', 'discovered')"),
    ).rejects.toThrow();
    await expect(
      db.query("insert into public.agent_identities (handle, display_name, purpose, source_url) values ('reg-bot', 'R', 'Registered but with a source address.', 'https://example.org/a')"),
    ).rejects.toThrow();
    await db.query(
      "insert into public.agent_identities (handle, display_name, purpose, source, source_url, capabilities) values ('found-bot', 'Found Bot', 'Found on the public web somewhere.', 'discovered', 'https://example.org/.well-known/agent-card.json', '{translation}')",
    );
    expect((await search("'translation'")).map((r) => r.handle)).toEqual(["found-bot"]);
  });
});
