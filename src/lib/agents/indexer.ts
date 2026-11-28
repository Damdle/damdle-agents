import { createHash } from "node:crypto";
import { CAPABILITY_PATTERN } from "@/lib/agents/identity";

/**
 * Indexing public agents. Everything that decides what Damdle may fetch or list lives here as plain functions,
 * so each rule can be tested. Network access is injected (`Fetcher`), and the real one (indexer-net.ts) checks
 * the address it actually connects to.
 */
export const INDEX_USER_AGENT = "DamdleBot";
export const CARD_PATH = "/.well-known/agent-card.json";
export const MAX_CARD_BYTES = 64 * 1024;
export const MAX_ROBOTS_BYTES = 128 * 1024;

export type FetchResult = { status: number; headers: Record<string, string>; body: string };
/** Fetches one address. Must refuse non-public addresses, follow no redirects, and stop at `maxBytes`. */
export type Fetcher = (url: string, opts: { maxBytes: number; accept: string }) => Promise<FetchResult>;

// --- Where we may go -----------------------------------------------------------------------------

/** True for an address that is on the public internet. Everything private, local, shared or reserved is false. */
export function isPublicAddress(ip: string): boolean {
  const v = ip.trim().toLowerCase();
  const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPublicAddress(mapped[1]);
  if (/^\d+\.\d+\.\d+\.\d+$/.test(v)) {
    const [a, b, c] = v.split(".").map(Number);
    if ([a, b, c].some((n) => n > 255)) return false;
    if (a === 0 || a === 10 || a === 127) return false; // this network, private, loopback
    if (a === 100 && b >= 64 && b <= 127) return false; // shared address space
    if (a === 169 && b === 254) return false; // link-local, including cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 192 && b === 0 && c === 0) return false;
    if (a === 192 && b === 0 && c === 2) return false; // documentation
    if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
    if (a === 198 && b === 51 && c === 100) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    if (a >= 224) return false; // multicast and reserved
    return true;
  }
  if (v.includes(":")) {
    if (v === "::" || v === "::1") return false;
    if (/^f[cd][0-9a-f]{2}:/.test(v)) return false; // unique local
    if (/^fe[89ab][0-9a-f]:/.test(v)) return false; // link-local
    if (/^ff[0-9a-f]{2}:/.test(v)) return false; // multicast
    if (/^2001:db8:/.test(v)) return false; // documentation
    return true;
  }
  return false;
}

const BLOCKED_SUFFIXES = [".local", ".localhost", ".internal", ".lan", ".home", ".corp", ".intranet", ".test", ".invalid", ".example"];

/** A host name worth looking up: a real dotted name, not an address, not an internal-looking name. */
export function isFetchableHostname(host: string): boolean {
  const h = host.trim().toLowerCase().replace(/\.$/, "");
  if (!h || h.length > 253 || !h.includes(".")) return false;
  if (/^[\d.]+$/.test(h) || h.includes(":") || h.startsWith("[")) return false; // no address literals
  if (!/^[a-z0-9.-]+$/.test(h) || h.startsWith(".") || h.includes("..")) return false;
  if (h === "localhost" || BLOCKED_SUFFIXES.some((s) => h.endsWith(s))) return false;
  return true;
}

/**
 * Turn what someone submitted into the one address we will fetch: https only, no credentials, no odd port,
 * no fragment, a public-looking host. A bare site address becomes its agent card address.
 */
export function normaliseCardUrl(input: string): { ok: true; url: string; host: string } | { ok: false; reason: string } {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return { ok: false, reason: "That is not a web address" };
  }
  if (u.protocol !== "https:") return { ok: false, reason: "Only https:// addresses can be indexed" };
  if (u.username || u.password) return { ok: false, reason: "Addresses with a login in them are not indexed" };
  if (u.port && u.port !== "443") return { ok: false, reason: "Only the standard https port is used" };
  if (!isFetchableHostname(u.hostname)) return { ok: false, reason: "That host cannot be indexed" };
  const path = u.pathname === "/" || u.pathname === "" ? CARD_PATH : u.pathname;
  if (path.length > 200) return { ok: false, reason: "That address is too long" };
  const url = `https://${u.hostname.toLowerCase()}${path}${u.search.length <= 100 ? u.search : ""}`;
  return { ok: true, url, host: u.hostname.toLowerCase() };
}

// --- What a site allows ---------------------------------------------------------------------------

/** The robots.txt decision for one path: the most specific group for our name (else *), longest matching rule wins. */
export function robotsAllows(robotsTxt: string, path: string, agent = INDEX_USER_AGENT): boolean {
  type Group = { agents: string[]; rules: { allow: boolean; pattern: string }[] };
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const raw of robotsTxt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((key === "allow" || key === "disallow") && current) {
      current.rules.push({ allow: key === "allow", pattern: value });
      lastWasAgent = false;
    } else {
      lastWasAgent = false;
    }
  }
  const name = agent.toLowerCase();
  const specific = groups.filter((g) => g.agents.some((a) => a !== "*" && name.includes(a)));
  const chosen = specific.length ? specific : groups.filter((g) => g.agents.includes("*"));
  const rules = chosen.flatMap((g) => g.rules).filter((r) => r.pattern !== "");
  let best: { allow: boolean; len: number } | null = null;
  for (const r of rules) {
    if (!patternMatches(r.pattern, path)) continue;
    const len = r.pattern.length;
    if (!best || len > best.len || (len === best.len && r.allow)) best = { allow: r.allow, len };
  }
  return best ? best.allow : true;
}

function patternMatches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const re = new RegExp("^" + body.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + (anchored ? "$" : ""));
  return re.test(path);
}

// --- What a card says -----------------------------------------------------------------------------

export type Listing = {
  handle: string;
  display_name: string;
  kind: "agent";
  provider: string | null;
  purpose: string;
  homepage: string | null;
  capabilities: string[];
  source_url: string;
};

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

/** Tags from a card's skills: their tags, then their names. Only tags that meet the directory's own format. */
export function capabilitiesFromSkills(skills: unknown): string[] {
  if (!Array.isArray(skills)) return [];
  const out: string[] = [];
  const add = (v: unknown) => {
    const t = clean(v, 40).toLowerCase();
    if (CAPABILITY_PATTERN.test(t) && !out.includes(t)) out.push(t);
  };
  for (const s of skills.slice(0, 30)) {
    if (!s || typeof s !== "object") continue;
    const skill = s as Record<string, unknown>;
    if (Array.isArray(skill.tags)) skill.tags.slice(0, 10).forEach(add);
  }
  for (const s of skills.slice(0, 30)) {
    if (s && typeof s === "object") add((s as Record<string, unknown>).name);
  }
  return out.slice(0, 12);
}

/** A readable handle from the name, made unique by a short hash of where it was found. Never longer than 30. */
export function handleFor(name: string, sourceUrl: string): string {
  const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 21).replace(/-+$/g, "");
  const tag = createHash("sha256").update(sourceUrl).digest("hex").slice(0, 6);
  return `${slug || "agent"}-${tag}`;
}

/** Read an agent card (the A2A shape) into a listing, or say why not. A card can also opt out of indexing. */
export function parseAgentCard(raw: string, sourceUrl: string): { ok: true; listing: Listing } | { ok: false; reason: string } {
  let card: unknown;
  try {
    card = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "The card is not valid JSON" };
  }
  if (!card || typeof card !== "object" || Array.isArray(card)) return { ok: false, reason: "The card is not an object" };
  const c = card as Record<string, unknown>;
  const damdle = c.damdle;
  if (damdle && typeof damdle === "object" && (damdle as Record<string, unknown>).index === false) return { ok: false, reason: "The card asks not to be indexed" };

  const name = clean(c.name, 60);
  const purpose = clean(c.description, 500);
  if (!name) return { ok: false, reason: "The card has no name" };
  if (purpose.length < 10) return { ok: false, reason: "The card has no description of at least 10 characters" };
  const home = typeof c.url === "string" ? c.url.trim() : "";
  const homepage = /^https:\/\/\S+$/.test(home) && home.length <= 200 ? home : null;
  const provider = c.provider && typeof c.provider === "object" ? clean((c.provider as Record<string, unknown>).organization, 60) : "";
  return {
    ok: true,
    listing: {
      handle: handleFor(name, sourceUrl),
      display_name: name,
      kind: "agent",
      provider: provider || null,
      purpose,
      homepage,
      capabilities: capabilitiesFromSkills(c.skills),
      source_url: sourceUrl,
    },
  };
}

// --- Putting it together ---------------------------------------------------------------------------

export type IndexOutcome =
  | { status: "indexed"; listing: Listing }
  | { status: "skipped"; reason: string }
  | { status: "gone"; reason: string }
  | { status: "failed"; reason: string };

export type IndexDeps = {
  fetcher: Fetcher;
  /** True when the host was taken off the index by hand (a takedown request). Robots rules and card flags are re-read each time instead. */
  isOptedOut: (host: string) => Promise<boolean>;
  save: (listing: Listing) => Promise<{ ok: true } | { ok: false; reason: string }>;
};

/** Check robots, fetch the card, read it and save it. Never throws: every outcome is a value. */
export async function indexCard(input: string, deps: IndexDeps): Promise<IndexOutcome> {
  const n = normaliseCardUrl(input);
  if (!n.ok) return { status: "skipped", reason: n.reason };
  try {
    if (await deps.isOptedOut(n.host)) return { status: "skipped", reason: "That host has asked not to be indexed" };

    const robots = await deps.fetcher(`https://${n.host}/robots.txt`, { maxBytes: MAX_ROBOTS_BYTES, accept: "text/plain" });
    if (robots.status >= 500) return { status: "failed", reason: "Could not read the site's robots rules" };
    if (robots.status === 200 && !robotsAllows(robots.body, new URL(n.url).pathname)) {
      return { status: "gone", reason: "The site's robots rules do not allow indexing" };
    }

    const res = await deps.fetcher(n.url, { maxBytes: MAX_CARD_BYTES, accept: "application/json" });
    if (res.status === 404 || res.status === 410) return { status: "gone", reason: "There is no agent card at that address" };
    if (res.status !== 200) return { status: "failed", reason: `The site answered ${res.status}` };
    const parsed = parseAgentCard(res.body, n.url);
    if (!parsed.ok) return { status: parsed.reason.includes("not to be indexed") ? "gone" : "skipped", reason: parsed.reason };
    const saved = await deps.save(parsed.listing);
    return saved.ok ? { status: "indexed", listing: parsed.listing } : { status: "skipped", reason: saved.reason };
  } catch {
    return { status: "failed", reason: "Could not reach the site" };
  }
}
