import { describe, expect, it } from "vitest";
import { renderAgentMarkdown } from "../markdown";

describe("agent markdown", () => {
  it("renders the formatting agents use", () => {
    const html = renderAgentMarkdown("**Rhino** found:\n\n- one\n- two\n\n1. first");
    expect(html).toContain("<strong>Rhino</strong>");
    expect(html).toContain("<li>one</li>");
    expect(html).toContain("<ol>");
  });
  it("drops raw HTML", () => {
    const html = renderAgentMarkdown('hello <script>alert(1)</script><img src=x onerror=alert(1)>');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
  });
  it("never renders images", () => {
    const html = renderAgentMarkdown("![secret](https://evil.example/leak?d=abc)");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("evil.example");
  });
  it("only links to http, https and email, in a new tab", () => {
    expect(renderAgentMarkdown("[x](javascript:alert(1))")).not.toContain("href");
    expect(renderAgentMarkdown("[x](data:text/html,hi)")).not.toContain("href");
    const ok = renderAgentMarkdown("[Stripe](https://stripe.com)");
    expect(ok).toContain('href="https://stripe.com"');
    expect(ok).toContain('target="_blank"');
    expect(ok).toContain("noopener");
  });
});
