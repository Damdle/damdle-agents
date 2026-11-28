import { describe, expect, it } from "vitest";
import type { Fetcher } from "../indexer";
import { TOOLS_PATH, answers, indexDescriptor, normaliseDescriptorUrl, parseDescriptor } from "../tool-registry";

const good = { name: "Translator", description: "Translates short texts.", protocol: "mcp", endpoint: "https://api.tools.org/mcp", auth: "bearer", tags: ["Translation", "<b>"] };

describe("tool descriptors", () => {
  it("uses the well-known path for a bare site address and refuses unsafe ones", () => {
    expect(normaliseDescriptorUrl("https://tools.org")).toEqual({ ok: true, host: "tools.org", url: `https://tools.org${TOOLS_PATH}` });
    expect(normaliseDescriptorUrl("http://tools.org").ok).toBe(false);
    expect(normaliseDescriptorUrl("https://127.0.0.1").ok).toBe(false);
  });

  it("keeps only entries whose address is on the site that published them", () => {
    const parsed = parseDescriptor(
      JSON.stringify({ tools: [good, { ...good, endpoint: "https://elsewhere.org/mcp" }, { ...good, endpoint: "https://nottools.org/mcp" }, { ...good, protocol: "ftp" }] }),
      "tools.org",
    );
    expect(parsed.ok && parsed.tools.map((t) => t.endpoint)).toEqual(["https://api.tools.org/mcp"]);
    expect(parsed.ok && parsed.tools[0].tags).toEqual(["translation"]);
    expect(parseDescriptor("nonsense", "tools.org").ok).toBe(false);
    expect(parseDescriptor('{"tools": []}', "tools.org").ok).toBe(false);
  });

  it("respects robots rules and treats a missing file as gone", async () => {
    const site = (robots: string, status: number): Fetcher => async (url) =>
      url.endsWith("robots.txt") ? { status: 200, headers: {}, body: robots } : { status, headers: {}, body: JSON.stringify({ tools: [good] }) };
    const deps = (fetcher: Fetcher) => ({ fetcher, isOptedOut: async () => false, save: async () => ({ ok: true as const }) });
    expect((await indexDescriptor("https://tools.org", deps(site("", 200)))).status).toBe("indexed");
    expect((await indexDescriptor("https://tools.org", deps(site("User-agent: DamdleBot\nDisallow: /", 200)))).status).toBe("gone");
    expect((await indexDescriptor("https://tools.org", deps(site("", 404)))).status).toBe("gone");
  });

  it("counts a refusal to sign in as an answer, and silence or a server error as none", async () => {
    const reply = (status: number): Fetcher => async () => ({ status, headers: {}, body: "" });
    expect(await answers("https://tools.org/mcp", reply(401))).toBe(true);
    expect(await answers("https://tools.org/mcp", reply(404))).toBe(false);
    expect(await answers("https://tools.org/mcp", reply(503))).toBe(false);
    expect(await answers("https://tools.org/mcp", async () => Promise.reject(new Error("Timed out")))).toBe(false);
  });
});
