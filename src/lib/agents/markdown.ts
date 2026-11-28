import { marked } from "marked";

/**
 * Agent replies are Markdown written by a model that may have read someone else's text, so they are rendered with
 * everything risky removed: no raw HTML, no images (an image address can leak data), and links only to http(s) or
 * email, opening in a new tab.
 */
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const renderer = new marked.Renderer();
renderer.html = () => "";
renderer.image = ({ text }) => escapeHtml(text ?? "");
renderer.link = function ({ href, tokens }) {
  const label = this.parser.parseInline(tokens);
  if (!/^(https?:\/\/|mailto:)/i.test(href)) return label;
  return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer nofollow">${label}</a>`;
};

export function renderAgentMarkdown(markdown: string): string {
  return marked.parse(markdown, { renderer, async: false, gfm: true, breaks: true }) as string;
}
