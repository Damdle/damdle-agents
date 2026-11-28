import { describe, expect, it } from "vitest";
import { ownedDomain, readEntry } from "../mcp-registry";

const entry = (name: string, url: string, status = "active", extra: Record<string, unknown> = {}) => ({
  server: { name, title: "Search", description: "Searches a catalogue.", remotes: [{ type: "streamable-http", url }], ...extra },
  _meta: { "io.modelcontextprotocol.registry/official": { status } },
});

describe("MCP registry entries", () => {
  it("are owned only when the endpoint is on the domain the name proves", () => {
    expect(ownedDomain("com.example/search", "example.com")).toBe("example.com");
    expect(ownedDomain("com.example/search", "mcp.example.com")).toBe("example.com");
    expect(ownedDomain("com.example/search", "notexample.com")).toBeNull();
    expect(ownedDomain("com.example/search", "example.com.evil.net")).toBeNull();
    expect(ownedDomain("io.github.someone/search", "someone.github.io")).toBeNull();
  });

  it("are listed, removed or left out", () => {
    expect(readEntry(entry("com.example/search", "https://example.com/mcp"))).toMatchObject({ action: "list", tool: { endpoint: "https://example.com/mcp", auth: "unknown" } });
    expect(readEntry(entry("com.example/search", "https://example.com/mcp", "deleted"))).toEqual({ action: "remove", name: "com.example/search" });
    for (const url of ["http://example.com/mcp", "https://other.net/mcp", "https://example.com/{tenant}/mcp", "https://user:pw@example.com/mcp", "https://example.com/mcp?key=abc", "https://127.0.0.1/mcp"]) {
      expect(readEntry(entry("com.example/search", url)).action, url).toBe("remove");
    }
    expect(readEntry(entry("bad name", "https://example.com/mcp")).action).toBe("skip");
  });

  it("leave out temporary addresses and template text", () => {
    expect(readEntry(entry("life.lhr.abc/search", "https://abc.lhr.life/mcp")).action).toBe("remove");
    expect(readEntry(entry("com.example/search", "https://example.com/mcp", "active", { description: "Description of my MCP server" })).action).toBe("remove");
  });

  it("leave out explicit services, and keep the tools that guard against them", () => {
    const listed = (description: string, url = "https://example.com/mcp") => readEntry(entry("com.example/search", url, "active", { description })).action;
    for (const d of ["Search adult porn video clips (18+).", "Read-only search of an escort directory.", "Chat with cam girls."]) expect(listed(d), d).toBe("remove");
    for (const d of ["Detects porn and flags it for moderation.", "Sex-work law in 196 countries.", "Escort carrier convoy schedules.", "Adult education course catalogue."]) expect(listed(d), d).toBe("list");
    expect(readEntry(entry("porn.example/search", "https://example.porn/mcp")).action).toBe("remove");
  });

  it("are cleaned, because publishers wrote them", () => {
    const r = readEntry(entry("com.example/search", "https://example.com/mcp", "active", { title: "A‮b\u0000c", description: "x".repeat(2000) }));
    expect(r.action === "list" && r.tool.name).toBe("Abc");
    expect(r.action === "list" && r.tool.description.length).toBeLessThanOrEqual(500);
  });
});
