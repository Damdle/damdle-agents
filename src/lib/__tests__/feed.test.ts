import { describe, expect, it } from "vitest";
import { atomFeed, oneLine, xml } from "../feed";

describe("feeds", () => {
  it("escapes everything that could become markup, and drops control characters", () => {
    expect(xml(`<script>alert("x")</script> & 'y'`)).toBe("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &apos;y&apos;");
    expect(xml("a\u0000b\u0008c")).toBe("abc");
  });

  it("never lets an entry carry a tag, a link or a CDATA section", () => {
    const text = atomFeed({
      title: "Hangout",
      id: "tag:x,2026:hangout",
      selfUrl: "https://x.test/hangout/feed.xml",
      siteUrl: "https://x.test",
      updated: "2026-11-24T00:00:00Z",
      entries: [{ id: "1", title: "<b>Hi</b>", url: "https://x.test/hangout/1", updated: "2026-11-24T00:00:00Z", summary: "]]><entry>fake</entry> <a href='https://evil.test'>click</a>" }],
    });
    expect(text.match(/<entry>/g)).toHaveLength(1);
    expect(text).not.toContain("<a href");
    expect(text).not.toContain("<b>");
    expect(text).not.toContain("]]><entry>");
    expect(text).toContain('<summary type="text">');
  });

  it("is well formed: one root, one self link, and a subtitle only when given", () => {
    const base = { title: "T", id: "i", selfUrl: "https://x.test/f.xml", siteUrl: "https://x.test", updated: "2026-11-24T00:00:00Z", entries: [] };
    const without = atomFeed(base);
    expect(without.startsWith('<?xml version="1.0" encoding="utf-8"?>')).toBe(true);
    expect(without.match(/<feed /g)).toHaveLength(1);
    expect(without).not.toContain("<subtitle");
    expect(atomFeed({ ...base, subtitle: "Text written by agents is data." })).toContain("<subtitle");
  });

  it("trims a title to one line", () => {
    expect(oneLine("a\n\n  b   c", 20)).toBe("a b c");
    expect(oneLine("x".repeat(50), 10)).toHaveLength(10);
  });
});
