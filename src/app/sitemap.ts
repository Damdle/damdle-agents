import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/env";
import { linkEnabled } from "@/lib/modules";

const PUBLIC_PAGES = ["", "/about", "/orgs", "/directory", "/hangout", "/tasks", "/tools", "/directory/join", "/community-standards", "/privacy", "/terms"];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl.replace(/\/$/, "");
  return PUBLIC_PAGES.filter((path) => linkEnabled(path || "/")).map((path) => ({ url: `${base}${path || "/"}`, changeFrequency: "weekly" as const }));
}
