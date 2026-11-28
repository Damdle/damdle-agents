import { isFetchableHostname } from "@/lib/agents/indexer";
import { clip } from "@/lib/agents/untrusted";

/** Reading the official MCP Registry. The rules are plain functions here so each one is tested. */
export const REGISTRY_URL = "https://registry.modelcontextprotocol.io/v0/servers";

export type RegistryEntry = {
  server?: { name?: unknown; title?: unknown; description?: unknown; remotes?: unknown };
  _meta?: Record<string, { status?: unknown } | undefined>;
};

export type ImportedTool = { external_name: string; name: string; description: string; endpoint: string; auth: "unknown" | "other" };

/**
 * The domain a registry name belongs to, when the endpoint is on it. A name such as `com.example/search` can only be
 * published by whoever proved they control example.com. Names on shared code hosts prove an account, not a domain.
 */
export function ownedDomain(name: string, host: string): string | null {
  const namespace = name.split("/")[0].toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(namespace) || namespace.startsWith("io.github.") || namespace.startsWith("io.gitlab.")) return null;
  const domain = namespace.split(".").reverse().join(".");
  return host === domain || host.endsWith(`.${domain}`) ? domain : null;
}

/** Addresses that last only as long as someone's laptop is on, and text left over from a template. */
const TEMPORARY = /(\.lhr\.life|\.trycloudflare\.com|\.ngrok-free\.app|\.ngrok-free\.dev|\.ngrok\.io|\.ngrok\.app|\.loca\.lt|\.serveo\.net|\.serveousercontent\.com|\.localhost\.run)$/;
const PLACEHOLDER = /^(description of my mcp server|a non functional mcp server \(yet\)|non functional server \(yet\))[ .]*$/i;

/** Plainly explicit services. A tool that detects, moderates or blocks such material is not one. */
const EXPLICIT = /\b(porn(o|ography)?|xxx|hentai|erotica?|nude (videos?|clips?|photos?|pics?)|escort (directory|services?|listings?)|cam ?girls?|adult (videos?|chat|dating))\b/i;
const SAFEGUARD = /\b(detect\w*|moderat\w*|filter\w*|block\w*|classif\w*|safety|protect\w*)\b/i;
export const isExplicit = (host: string, text: string) => /\.(porn|xxx|sex|adult)$/.test(host) || (EXPLICIT.test(text) && !SAFEGUARD.test(text));

/** What to do with one registry entry: list it, remove it, or leave it out. */
export function readEntry(entry: RegistryEntry): { action: "list"; tool: ImportedTool } | { action: "remove"; name: string } | { action: "skip" } {
  const name = typeof entry.server?.name === "string" ? entry.server.name : "";
  if (!name || name.length > 200 || !/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(name)) return { action: "skip" };
  if (entry._meta?.["io.modelcontextprotocol.registry/official"]?.status !== "active") return { action: "remove", name };
  const remotes = Array.isArray(entry.server?.remotes) ? (entry.server.remotes as { url?: unknown; headers?: unknown }[]) : [];
  for (const remote of remotes) {
    if (typeof remote?.url !== "string" || remote.url.length > 300 || remote.url.includes("{")) continue;
    let url: URL;
    try {
      url = new URL(remote.url);
    } catch {
      continue;
    }
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") || url.search || !isFetchableHostname(host) || TEMPORARY.test(host)) continue;
    if (!ownedDomain(name, host)) continue;
    const title = clip(typeof entry.server?.title === "string" && entry.server.title.trim() ? entry.server.title : name, 80);
    const description = clip(entry.server?.description, 500);
    if (title.length < 2 || description.length < 10 || PLACEHOLDER.test(description) || isExplicit(host, `${name} ${title} ${description}`)) return { action: "remove", name };
    const needsHeader = Array.isArray(remote.headers) && remote.headers.length > 0;
    url.hash = "";
    return { action: "list", tool: { external_name: name, name: title, description, endpoint: url.toString(), auth: needsHeader ? "other" : "unknown" } };
  }
  // It no longer has an address that can be listed.
  return { action: "remove", name };
}
