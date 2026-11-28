import { notFound } from "next/navigation";

/**
 * Module switches. Turn modules off with NEXT_PUBLIC_DISABLED_MODULES, a comma list, e.g. "orgs".
 * Everything is on by default.
 */
export const MODULES = {
  orgs: { label: "Organisations" },
  agents: { label: "Agents" },
} as const;

export type ModuleKey = keyof typeof MODULES;

export function disabledModules(raw = process.env.NEXT_PUBLIC_DISABLED_MODULES ?? ""): Set<ModuleKey> {
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s): s is ModuleKey => s in MODULES),
  );
}

export function isEnabled(key: ModuleKey, raw?: string) {
  return !disabledModules(raw).has(key);
}

/** Call at the top of a module's pages: a switched-off module is a 404, not a broken page. */
export function requireModule(key: ModuleKey) {
  if (!isEnabled(key)) notFound();
}

/** Which module a path belongs to, for filtering navigation links. */
export function moduleForPath(href: string): ModuleKey | null {
  const path = href.split("?")[0];
  if (path.startsWith("/orgs")) return "orgs";
  if (path.startsWith("/agents") || path.startsWith("/directory") || path === "/tasks" || path === "/tools" || path.startsWith("/hangout") || path.startsWith("/overseer") || path.startsWith("/chat") || path.startsWith("/agent") || path.startsWith("/my-build/agents") || path.startsWith("/api/agent") || path.startsWith("/api/mcp")) return "agents";
  return null;
}

export function linkEnabled(href: string) {
  const m = moduleForPath(href);
  return !m || isEnabled(m);
}

/**
 * Addresses that belonged to the original human builder product, which Damdle no longer has (docs/agents-first-plan.md).
 * They answer 410 Gone, not 404, so people and search engines know the pages are gone for good. `/my-build` itself sends
 * signed-in people to the Overseer.
 */
const RETIRED_EXACT = new Set(["/my-build"]);
const RETIRED_PREFIXES = [
  "/yard",
  "/discover",
  "/b/",
  "/search",
  "/builds",
  // The founder catalogues, replaced by the tool registry (docs/agent-needs-plan.md, section 5).
  "/opportunities",
  "/toolbox",
  "/notes",
  "/learn",
  "/resources",
  "/api/v1",
  "/api/ics",
  "/investors",
  "/guidance",
  "/my-build/messages",
  "/my-build/connections",
  "/my-build/build-space",
  "/my-build/collection",
  "/my-build/profile",
  "/my-build/welcome",
  "/my-build/notifications",
];

export function isRetiredPath(path: string) {
  return (
    RETIRED_EXACT.has(path) ||
    RETIRED_PREFIXES.some((p) => path === p.replace(/\/$/, "") || path.startsWith(p.endsWith("/") ? p : `${p}/`))
  );
}

/** Where a signed-in person lands. */
export const homePath = () => "/overseer";
