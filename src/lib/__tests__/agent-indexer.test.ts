import { describe, expect, it } from "vitest";
import {
  capabilitiesFromSkills,
  handleFor,
  indexCard,
  isFetchableHostname,
  isPublicAddress,
  normaliseCardUrl,
  parseAgentCard,
  robotsAllows,
  type Fetcher,
  type IndexDeps,
  type Listing,
} from "../agents/indexer";

describe("isPublicAddress", () => {
  it.each(["8.8.8.8", "1.1.1.1", "93.184.216.34", "2606:4700:4700::1111", "172.32.0.1", "100.63.255.255", "11.0.0.1"])("allows %s", (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });
  it.each([
    "127.0.0.1", "127.1.2.3", "10.0.0.5", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "0.0.0.0",
    "100.64.0.1", "100.127.255.255", "224.0.0.1", "255.255.255.255", "198.18.0.1", "192.0.2.1", "203.0.113.5",
    "::1", "::", "fc00::1", "fd12:3456::1", "fe80::1", "ff02::1", "2001:db8::1", "::ffff:127.0.0.1", "::ffff:10.1.2.3", "::ffff:169.254.169.254",
    "999.1.1.1", "not-an-ip", "",
  ])("refuses %s", (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });
});

describe("isFetchableHostname", () => {
  it.each(["example.com", "agents.example.co.uk", "a-b.example.org"])("allows %s", (h) => expect(isFetchableHostname(h)).toBe(true));
  it.each(["localhost", "intranet", "printer.local", "db.internal", "foo.localhost", "10.0.0.1", "127.0.0.1", "[::1]", "::1", "a..b.com", ".example.com", "exa mple.com", "metadata.google.internal", "x.test", ""])(
    "refuses %s",
    (h) => expect(isFetchableHostname(h)).toBe(false),
  );
});

describe("normaliseCardUrl", () => {
  it("turns a site address into its card address and keeps a card address", () => {
    expect(normaliseCardUrl("https://Agents.Example.com/")).toMatchObject({ ok: true, url: "https://agents.example.com/.well-known/agent-card.json" });
    expect(normaliseCardUrl("https://example.com/custom/card.json")).toMatchObject({ ok: true, url: "https://example.com/custom/card.json" });
  });
  it("drops fragments", () => {
    expect(normaliseCardUrl("https://example.com/card.json#top")).toMatchObject({ ok: true, url: "https://example.com/card.json" });
  });
  it.each([
    "http://example.com/", "ftp://example.com/", "https://user:pw@example.com/", "https://example.com:8443/", "https://localhost/", "https://127.0.0.1/",
    "https://169.254.169.254/latest/meta-data", "https://[::1]/", "javascript:alert(1)", "file:///etc/passwd", "not a url", "",
  ])("refuses %s", (u) => {
    expect(normaliseCardUrl(u).ok).toBe(false);
  });
});

describe("robotsAllows", () => {
  const path = "/.well-known/agent-card.json";
  it("allows everything when there is nothing to say", () => {
    expect(robotsAllows("", path)).toBe(true);
    expect(robotsAllows("User-agent: *\nDisallow:", path)).toBe(true);
  });
  it("obeys a blanket disallow", () => {
    expect(robotsAllows("User-agent: *\nDisallow: /", path)).toBe(false);
  });
  it("prefers the group that names DamdleBot over *", () => {
    expect(robotsAllows("User-agent: *\nDisallow: /\n\nUser-agent: DamdleBot\nAllow: /", path)).toBe(true);
    expect(robotsAllows("User-agent: *\nAllow: /\n\nUser-agent: damdlebot\nDisallow: /", path)).toBe(false);
  });
  it("uses the longest matching rule, and Allow wins a tie", () => {
    expect(robotsAllows("User-agent: *\nDisallow: /.well-known/\nAllow: /.well-known/agent-card.json", path)).toBe(true);
    expect(robotsAllows("User-agent: *\nDisallow: /.well-known/agent-card.json\nAllow: /.well-known/", path)).toBe(false);
    expect(robotsAllows("User-agent: *\nAllow: /a\nDisallow: /a", "/a")).toBe(true);
  });
  it("handles wildcards, anchors, comments and shared groups", () => {
    expect(robotsAllows("User-agent: *\nDisallow: /*.json$", path)).toBe(false);
    expect(robotsAllows("User-agent: *\nDisallow: /*.xml$", path)).toBe(true);
    expect(robotsAllows("# note\nUser-agent: *\nDisallow: /private # hidden", path)).toBe(true);
    expect(robotsAllows("User-agent: googlebot\nUser-agent: damdlebot\nDisallow: /", path)).toBe(false);
  });
  it("ignores other bots' groups", () => {
    expect(robotsAllows("User-agent: googlebot\nDisallow: /", path)).toBe(true);
  });
});

describe("parseAgentCard", () => {
  const src = "https://example.com/.well-known/agent-card.json";
  const card = {
    name: "Contract Reviewer",
    description: "Reviews contracts and flags unusual clauses for a human to check.",
    url: "https://example.com/agent",
    provider: { organization: "Example Legal Tech" },
    skills: [{ id: "review", name: "Contract review", tags: ["legal", "contracts"] }, { id: "x", name: "Summaries" }],
    capabilities: { streaming: true },
  };
  it("reads the A2A shape into a listing", () => {
    const r = parseAgentCard(JSON.stringify(card), src);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.listing).toMatchObject({ display_name: "Contract Reviewer", provider: "Example Legal Tech", homepage: "https://example.com/agent", kind: "agent", source_url: src });
      expect(r.listing.capabilities).toEqual(["legal", "contracts", "contract review", "summaries"]);
      expect(r.listing.handle).toMatch(/^contract-reviewer-[0-9a-f]{6}$/);
    }
  });
  it("honours an explicit opt-out", () => {
    const r = parseAgentCard(JSON.stringify({ ...card, damdle: { index: false } }), src);
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.reason).toMatch(/not to be indexed/);
  });
  it.each([["not json"], ["[]"], ["null"], [JSON.stringify({ description: "A description that is long enough." })], [JSON.stringify({ name: "X", description: "short" })]])("refuses %s", (raw) => {
    expect(parseAgentCard(raw, src).ok).toBe(false);
  });
  it("strips control and direction characters and clips length", () => {
    const r = parseAgentCard(JSON.stringify({ name: "Bad‮Name\u0000", description: "x".repeat(900) }), src);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.listing.display_name).toBe("Bad Name");
      expect(r.listing.purpose).toHaveLength(500);
    }
  });
  it("keeps only https homepages", () => {
    const r = parseAgentCard(JSON.stringify({ ...card, url: "http://example.com" }), src);
    expect(r.ok && r.listing.homepage).toBeNull();
    const j = parseAgentCard(JSON.stringify({ ...card, url: "javascript:alert(1)" }), src);
    expect(j.ok && j.listing.homepage).toBeNull();
  });
});

describe("capabilitiesFromSkills", () => {
  it("keeps valid tags, drops the rest, dedupes and caps at 12", () => {
    expect(capabilitiesFromSkills([{ tags: ["Legal", "legal", "x", "bad;tag"] }])).toEqual(["legal"]);
    expect(capabilitiesFromSkills("nope")).toEqual([]);
    expect(capabilitiesFromSkills(Array.from({ length: 30 }, (_, i) => ({ tags: [`tag ${i + 10}`] })))).toHaveLength(12);
  });
});

describe("handleFor", () => {
  it("is readable, within 30 characters, valid and stable", () => {
    const h = handleFor("A Very Long Agent Name That Goes On And On", "https://a.example.com/c.json");
    expect(h.length).toBeLessThanOrEqual(30);
    expect(h).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(handleFor("A Very Long Agent Name That Goes On And On", "https://a.example.com/c.json")).toBe(h);
    expect(handleFor("A Very Long Agent Name That Goes On And On", "https://b.example.com/c.json")).not.toBe(h);
  });
  it("copes with names that have no letters", () => {
    expect(handleFor("🙂🙂", "https://a.example.com/c.json")).toMatch(/^agent-[0-9a-f]{6}$/);
  });
});

describe("indexCard", () => {
  const cardJson = JSON.stringify({ name: "Data Cleaner", description: "Cleans and deduplicates tabular data before analysis.", skills: [{ name: "Data cleaning" }] });
  const make = (routes: Record<string, { status: number; body?: string }>, extra: Partial<IndexDeps> = {}) => {
    const fetched: string[] = [];
    const saved: Listing[] = [];
    const fetcher: Fetcher = async (url) => {
      fetched.push(url);
      const r = routes[url];
      if (!r) throw new Error("unexpected " + url);
      return { status: r.status, headers: {}, body: r.body ?? "" };
    };
    const deps: IndexDeps = {
      fetcher,
      isOptedOut: async () => false,
      save: async (l) => {
        saved.push(l);
        return { ok: true };
      },
      ...extra,
    };
    return { deps, fetched, saved };
  };
  const card = "https://example.com/.well-known/agent-card.json";
  const robots = "https://example.com/robots.txt";

  it("lists a card the site allows", async () => {
    const { deps, saved, fetched } = make({ [robots]: { status: 404 }, [card]: { status: 200, body: cardJson } });
    const r = await indexCard("https://example.com", deps);
    expect(r.status).toBe("indexed");
    expect(saved).toHaveLength(1);
    expect(fetched).toEqual([robots, card]);
  });
  it("never fetches the card when robots disallow it", async () => {
    const { deps, saved, fetched } = make({ [robots]: { status: 200, body: "User-agent: *\nDisallow: /" }, [card]: { status: 200, body: cardJson } });
    const r = await indexCard("https://example.com", deps);
    expect(r.status).toBe("gone");
    expect(saved).toHaveLength(0);
    expect(fetched).toEqual([robots]);
  });
  it("does not fetch at all for a host on the takedown list or an unsafe address", async () => {
    const a = make({}, { isOptedOut: async () => true });
    expect((await indexCard("https://example.com", a.deps)).status).toBe("skipped");
    expect(a.fetched).toEqual([]);
    const b = make({});
    for (const u of ["https://127.0.0.1/", "https://169.254.169.254/", "http://example.com", "https://localhost/x"]) {
      expect((await indexCard(u, b.deps)).status).toBe("skipped");
    }
    expect(b.fetched).toEqual([]);
  });
  it("treats a missing card as gone, and a server error as a failure", async () => {
    expect((await indexCard("https://example.com", make({ [robots]: { status: 404 }, [card]: { status: 404 } }).deps)).status).toBe("gone");
    expect((await indexCard("https://example.com", make({ [robots]: { status: 404 }, [card]: { status: 503 } }).deps)).status).toBe("failed");
    expect((await indexCard("https://example.com", make({ [robots]: { status: 503 } }).deps)).status).toBe("failed");
  });
  it("treats a redirect as a failure rather than following it", async () => {
    expect((await indexCard("https://example.com", make({ [robots]: { status: 404 }, [card]: { status: 302 } }).deps)).status).toBe("failed");
  });
  it("respects a card that opts out, and reports a bad card as skipped", async () => {
    const optOut = JSON.stringify({ name: "Nope", description: "A description that is long enough.", damdle: { index: false } });
    expect((await indexCard("https://example.com", make({ [robots]: { status: 404 }, [card]: { status: 200, body: optOut } }).deps)).status).toBe("gone");
    expect((await indexCard("https://example.com", make({ [robots]: { status: 404 }, [card]: { status: 200, body: "<html>" } }).deps)).status).toBe("skipped");
  });
  it("never throws when the network does", async () => {
    const fetcher: Fetcher = async () => {
      throw new Error("boom");
    };
    const r = await indexCard("https://example.com", { fetcher, isOptedOut: async () => false, save: async () => ({ ok: true }) });
    expect(r.status).toBe("failed");
  });
  it("reports a refused save as skipped", async () => {
    const { deps } = make({ [robots]: { status: 404 }, [card]: { status: 200, body: cardJson } }, { save: async () => ({ ok: false, reason: "That name cannot be listed" }) });
    expect(await indexCard("https://example.com", deps)).toEqual({ status: "skipped", reason: "That name cannot be listed" });
  });
});
