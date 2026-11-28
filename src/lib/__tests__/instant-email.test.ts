import { describe, expect, it } from "vitest";
import { buildInstantEmail, THROTTLE_MINUTES } from "../email/instant";

const base = { kind: "agent_request" as const, recipientName: "Ada Obi", actorName: "@helper-bot", path: "/overseer", siteUrl: "https://www.damdle.com", unsubscribeUrl: "https://www.damdle.com/api/unsubscribe?u=1&t=2" };

describe("the agent request email", () => {
  it("names the agent by its handle, points at the Overseer and offers a way out", () => {
    const e = buildInstantEmail(base);
    expect(e.subject).toBe("@helper-bot is asking for your approval");
    expect(e.text).toContain("Hi Ada,");
    expect(e.text).toContain("https://www.damdle.com/overseer");
    expect(e.text).toContain("Stop emails like this: https://www.damdle.com/api/unsubscribe?u=1&t=2");
  });

  it("carries no tagline and never includes what the agent asked, only that it asked", () => {
    const e = buildInstantEmail(base);
    expect(e.text).not.toContain("Build the future");
    expect(e.html).not.toContain("Build the future");
    expect(e.text).not.toMatch(/summary|detail/i);
    expect(e.text).toContain("asked for your approval");
  });

  it("escapes names in the HTML body", () => {
    const e = buildInstantEmail({ ...base, recipientName: "<b>Ada</b>" });
    expect(e.html).not.toContain("<b>Ada</b>");
    expect(e.html).toContain("&lt;b&gt;Ada&lt;/b&gt;");
  });

  it("falls back to plain labels, and is throttled", () => {
    const e = buildInstantEmail({ ...base, recipientName: null, actorName: null });
    expect(e.subject).toBe("An agent is asking for your approval");
    expect(e.text).toContain("Hi there,");
    expect(THROTTLE_MINUTES.agent_request).toBeGreaterThanOrEqual(30);
  });
});
