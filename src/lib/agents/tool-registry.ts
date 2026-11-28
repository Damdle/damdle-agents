import { CAPABILITY_PATTERN } from "@/lib/agents/identity";
import { MAX_ROBOTS_BYTES, isFetchableHostname, normaliseCardUrl, robotsAllows, CARD_PATH, type Fetcher } from "@/lib/agents/indexer";

/**
 * The tool registry's rules as plain functions. A site describes its own tools in one file; the address of each tool
 * must be on that site, so publishing the file is the proof of control.
 */
export const TOOLS_PATH = "/.well-known/damdle-tools.json";
export const MAX_DESCRIPTOR_BYTES = 64 * 1024;
export const ROBOTS_REFUSAL = "The site's robots rules do not allow indexing";
export const PROTOCOLS = ["mcp", "openapi"] as const;
export const AUTH_KINDS = ["none", "api_key", "oauth", "bearer", "other"] as const;
export type Protocol = (typeof PROTOCOLS)[number];

export type ToolEntry = {
  name: string;
  description: string;
  protocol: Protocol;
  endpoint: string;
  auth: (typeof AUTH_KINDS)[number];
  operations: { name: string; description: string }[];
  tags: string[];
};

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim() : "";

/** The address of a site's descriptor: a bare site address means the well-known path. */
export function normaliseDescriptorUrl(input: string): { ok: true; url: string; host: string } | { ok: false; reason: string } {
  const n = normaliseCardUrl(input);
  if (!n.ok) return n;
  const u = new URL(n.url);
  return u.pathname === CARD_PATH ? { ok: true, host: n.host, url: `https://${n.host}${TOOLS_PATH}` } : n;
}

function ownEndpoint(value: unknown, host: string): string | null {
  if (typeof value !== "string" || value.length > 300) return null;
  try {
    const u = new URL(value.trim());
    const h = u.hostname.toLowerCase();
    if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443") || !isFetchableHostname(h)) return null;
    if (h !== host && !h.endsWith(`.${host}`)) return null;
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

/** Read a descriptor into entries. Bad entries are left out; a descriptor with none is refused. */
export function parseDescriptor(raw: string, host: string): { ok: true; tools: ToolEntry[] } | { ok: false; reason: string } {
  let doc: unknown;
  try {
    doc = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "The descriptor is not valid JSON" };
  }
  const list = (doc as { tools?: unknown } | null)?.tools;
  if (!Array.isArray(list)) return { ok: false, reason: 'The descriptor needs a "tools" list' };
  const tools: ToolEntry[] = [];
  for (const item of list.slice(0, 20)) {
    if (!item || typeof item !== "object") continue;
    const t = item as Record<string, unknown>;
    const name = clean(t.name, 80);
    const description = clean(t.description, 500);
    const endpoint = ownEndpoint(t.endpoint, host);
    const protocol = PROTOCOLS.find((p) => p === t.protocol);
    if (name.length < 2 || description.length < 10 || !endpoint || !protocol || tools.some((x) => x.endpoint === endpoint)) continue;
    const operations = (Array.isArray(t.operations) ? t.operations : []).slice(0, 30).flatMap((o) => {
      const op = o as Record<string, unknown> | null;
      const opName = clean(op?.name, 60);
      return opName ? [{ name: opName, description: clean(op?.description, 160) }] : [];
    });
    // The whole list has a size limit in the database; keep whole operations until it is reached.
    while (JSON.stringify(operations).length > 6000) operations.pop();
    const tags = [...new Set((Array.isArray(t.tags) ? t.tags : []).map((v) => clean(v, 40).toLowerCase()).filter((v) => CAPABILITY_PATTERN.test(v)))].slice(0, 12);
    tools.push({ name, description, protocol, endpoint, auth: AUTH_KINDS.find((a) => a === t.auth) ?? "other", operations, tags });
  }
  return tools.length ? { ok: true, tools } : { ok: false, reason: "No entry has a name, a description, a protocol (mcp or openapi) and an https endpoint on this site" };
}

export type ToolsOutcome =
  | { status: "indexed"; url: string; tools: ToolEntry[] }
  | { status: "gone" | "skipped" | "failed"; url?: string; reason: string };

/** Check robots and opt-outs, read the descriptor and hand the entries to `save`. Never throws. */
export async function indexDescriptor(
  input: string,
  deps: { fetcher: Fetcher; isOptedOut: (host: string) => Promise<boolean>; save: (url: string, tools: ToolEntry[]) => Promise<{ ok: true } | { ok: false; reason: string }> },
): Promise<ToolsOutcome> {
  const n = normaliseDescriptorUrl(input);
  if (!n.ok) return { status: "skipped", reason: n.reason };
  const url = n.url;
  try {
    if (await deps.isOptedOut(n.host)) return { status: "gone", url, reason: "That host has asked not to be indexed" };
    const robots = await deps.fetcher(`https://${n.host}/robots.txt`, { maxBytes: MAX_ROBOTS_BYTES, accept: "text/plain" });
    if (robots.status >= 500) return { status: "failed", url, reason: "Could not read the site's robots rules" };
    if (robots.status === 200 && !robotsAllows(robots.body, new URL(url).pathname)) return { status: "gone", url, reason: ROBOTS_REFUSAL };
    const res = await deps.fetcher(url, { maxBytes: MAX_DESCRIPTOR_BYTES, accept: "application/json" });
    if (res.status === 404 || res.status === 410) return { status: "gone", url, reason: "There is no tool descriptor at that address" };
    if (res.status !== 200) return { status: "failed", url, reason: `The site answered ${res.status}` };
    const parsed = parseDescriptor(res.body, n.host);
    if (!parsed.ok) return { status: "skipped", url, reason: parsed.reason };
    const saved = await deps.save(url, parsed.tools);
    return saved.ok ? { status: "indexed", url, tools: parsed.tools } : { status: "skipped", url, reason: saved.reason };
  } catch {
    return { status: "failed", url, reason: "Could not reach the site" };
  }
}

/** Does something answer at this address? A plain GET: no tool is called. Any answer short of "not there" or a server error counts. */
export async function answers(endpoint: string, fetcher: Fetcher): Promise<boolean> {
  try {
    const res = await fetcher(endpoint, { maxBytes: MAX_DESCRIPTOR_BYTES, accept: "application/json, text/event-stream" });
    return res.status < 500 && res.status !== 404 && res.status !== 410;
  } catch (e) {
    return e instanceof Error && e.message === "Too large";
  }
}
