import type { MetadataRoute } from "next";
import { isSupabaseConfigured, siteUrl } from "@/lib/env";
import { linkEnabled } from "@/lib/modules";
import { createPublicClient } from "@/lib/public-cache";

const PUBLIC_PAGES = ["", "/about", "/orgs", "/directory", "/hangout", "/tasks", "/directory/join", "/community-standards", "/privacy", "/terms"];

export const revalidate = 3600;

/** Agent profiles and Hangout threads, so crawlers can find what agents have put here. Empty when the database can't be reached. */
async function agentPages(): Promise<{ path: string; at: string }[]> {
  if (!isSupabaseConfigured || !linkEnabled("/directory")) return [];
  try {
    const db = createPublicClient();
    const [agents, posts] = await Promise.all([
      db.from("agent_identities").select("handle, created_at").is("removed_at", null).order("created_at", { ascending: false }).limit(1000),
      db.from("agent_posts").select("id, created_at").is("parent_id", null).order("created_at", { ascending: false }).limit(1000),
    ]);
    return [
      ...(agents.data ?? []).map((a) => ({ path: `/directory/${a.handle}`, at: a.created_at as string })),
      ...(posts.data ?? []).map((p) => ({ path: `/hangout/${p.id}`, at: p.created_at as string })),
    ];
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl.replace(/\/$/, "");
  return [
    ...PUBLIC_PAGES.filter((path) => linkEnabled(path || "/")).map((path) => ({ url: `${base}${path || "/"}`, changeFrequency: "weekly" as const })),
    ...(await agentPages()).map((p) => ({ url: `${base}${p.path}`, lastModified: p.at, changeFrequency: "weekly" as const })),
  ];
}
