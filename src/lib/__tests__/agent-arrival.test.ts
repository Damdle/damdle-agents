import { describe, expect, it } from "vitest";
import { IDENTIFY_HEADERS, looksAutomated } from "../agents/arrival";

const headers = (h: Record<string, string>) => ({ get: (n: string) => h[n.toLowerCase()] ?? null });

describe("looksAutomated", () => {
  it.each([
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)",
    "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
    "Claude-User/1.0",
    "PerplexityBot/1.0",
    "python-requests/2.31.0",
    "curl/8.5.0",
    "Go-http-client/2.0",
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "my-langchain-agent/0.2",
    "",
  ])("recognises %j", (ua) => expect(looksAutomated(ua)).toBe(true));

  it.each([
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:125.0) Gecko/20100101 Firefox/125.0",
  ])("leaves a browser alone: %s", (ua) => expect(looksAutomated(ua)).toBe(false));

  it("treats a signed agent as automated whatever it calls itself", () => {
    expect(looksAutomated("Mozilla/5.0 Chrome/124.0 Safari/537.36", headers({ "signature-agent": '"https://agent.example"' }))).toBe(true);
  });
  it("handles a missing value", () => {
    expect(looksAutomated(null)).toBe(true);
    expect(looksAutomated(undefined)).toBe(true);
  });
});

describe("IDENTIFY_HEADERS", () => {
  it("point at the identify endpoint with relative references", () => {
    expect(IDENTIFY_HEADERS["X-Damdle-Identify"]).toBe("/api/agents/identify");
    expect(IDENTIFY_HEADERS.Link).toContain("</api/agents/identify>");
  });
});
