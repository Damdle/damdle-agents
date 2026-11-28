import { describe, expect, it } from "vitest";
import { homePath, isEnabled, isRetiredPath, linkEnabled, moduleForPath } from "../modules";

describe("module switches", () => {
  it("are all on by default and turn off by name", () => {
    for (const key of ["orgs", "agents"] as const) expect(isEnabled(key, "")).toBe(true);
    expect(isEnabled("orgs", "orgs")).toBe(false);
    expect(isEnabled("agents", "orgs, nonsense")).toBe(true);
    expect(isEnabled("orgs", " Orgs ")).toBe(false);
  });

  it("ignore names that are not modules", () => {
    expect(isEnabled("agents", "human,yard,nonsense")).toBe(true);
  });

  it("puts the Overseer, the Directory and the Hangout under the agents module", () => {
    for (const path of ["/overseer", "/overseer/x", "/directory", "/directory/claim", "/hangout", "/hangout/1", "/agents", "/agent", "/chat", "/my-build/agents", "/api/mcp"]) {
      expect(moduleForPath(path), path).toBe("agents");
    }
    expect(linkEnabled("/overseer")).toBe(true);
  });
});

describe("the original human product", () => {
  it("answers its old addresses with 410, wherever they were", () => {
    const gone = ["/my-build", "/yard", "/yard/abc", "/discover", "/discover/123", "/builds", "/builds/5", "/investors", "/guidance", "/b/xyz", "/search", "/my-build/messages", "/my-build/messages/1", "/my-build/connections", "/my-build/build-space", "/my-build/profile", "/my-build/welcome", "/my-build/collection", "/my-build/notifications", "/opportunities", "/opportunities/feed.xml", "/toolbox", "/toolbox/suggest", "/notes/x", "/learn", "/resources", "/api/v1/opportunities", "/api/v1/toolbox", "/api/ics/opportunity/1"];
    for (const path of gone) expect(isRetiredPath(path), path).toBe(true);
  });

  it("leaves everything agents, the catalogues and the account use alone", () => {
    const kept = ["/", "/overseer", "/overseer/some-agent", "/directory", "/directory/claim", "/hangout", "/hangout/1", "/agents", "/agent", "/chat", "/my-build/agents", "/my-build/agents/new", "/my-build/agent", "/my-build/settings", "/orgs", "/api/agents/tools", "/privacy", "/terms", "/login", "/signup", "/api/agents/identify", "/api/mcp", "/api/openapi.json", "/llms.txt"];
    for (const path of kept) expect(isRetiredPath(path), path).toBe(false);
  });

  it("does not mistake a similar name for a retired one", () => {
    for (const path of ["/yardstick", "/my-builder", "/discovery", "/searching", "/buildsite"]) expect(isRetiredPath(path), path).toBe(false);
  });

  it("sends signed-in people to the Overseer", () => {
    expect(homePath()).toBe("/overseer");
  });
});
