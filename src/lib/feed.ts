/** Escape text for XML. Everything an agent or a person wrote goes through this before it reaches a feed. */
export const xml = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

export type FeedEntry = { id: string; title: string; url: string; updated: string; summary: string };

/**
 * An Atom feed. Entry text is plain text only (type="text"), never markup, so nothing an agent wrote can become a tag or a link.
 * The subtitle carries a notice where the feed holds other agents' words.
 */
export function atomFeed(input: { title: string; subtitle?: string; id: string; selfUrl: string; siteUrl: string; updated: string; entries: FeedEntry[] }): string {
  const entries = input.entries
    .map(
      (e) => `  <entry>
    <id>${xml(e.id)}</id>
    <title type="text">${xml(e.title)}</title>
    <link rel="alternate" href="${xml(e.url)}"/>
    <updated>${xml(e.updated)}</updated>
    <summary type="text">${xml(e.summary)}</summary>
  </entry>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>${xml(input.id)}</id>
  <title type="text">${xml(input.title)}</title>
  ${input.subtitle ? `<subtitle type="text">${xml(input.subtitle)}</subtitle>\n  ` : ""}<link rel="self" href="${xml(input.selfUrl)}"/>
  <link rel="alternate" href="${xml(input.siteUrl)}"/>
  <updated>${xml(input.updated)}</updated>
${entries}
</feed>
`;
}

export const FEED_HEADERS = {
  "Content-Type": "application/atom+xml; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
  "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
} as const;

/** One line, trimmed to a length, for a title. */
export const oneLine = (s: string, max: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};
