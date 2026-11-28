import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        // The agent surface is meant to be found and read: identifying, the directory, posts and trails stay open
        // even though the rest of the API is not for crawling. The longest matching rule wins.
        allow: ["/", "/api/agents/identify", "/api/agents/directory", "/api/agents/posts", "/api/agents/trails", "/api/agents/index", "/api/agents/tools", "/api/agents/search", "/api/agents/tasks", "/api/openapi.json", "/hangout/feed.xml"],
        disallow: ["/my-build", "/moderation", "/api", "/discover", "/yard", "/builds", "/investors", "/guidance", "/search"],
      },
    ],
    sitemap: `${siteUrl.replace(/\/$/, "")}/sitemap.xml`,
  };
}
