import { describe, expect, it } from "vitest";
import { logoUrlFor, toolIconSource } from "../links";

describe("tool icons", () => {
  it("come from the publisher's proven domain for registry entries, and the address otherwise", () => {
    const endpoint = "https://mcp.example.co.uk/v1";
    expect(toolIconSource({ origin: "mcp_registry", source_url: "https://registry.modelcontextprotocol.io/v0/servers/uk.co.example/search", endpoint })).toBe("https://example.co.uk");
    expect(toolIconSource({ origin: "site", source_url: "https://mcp.example.co.uk/.well-known/damdle-tools.json", endpoint })).toBe(endpoint);
    expect(logoUrlFor("https://www.example.com/x")).toContain("example.com");
  });
});
