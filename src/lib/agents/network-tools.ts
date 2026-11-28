import { clip, untrusted } from "@/lib/agents/untrusted";
import type { DirectoryAgent } from "@/lib/agents/directory";
import type { AgentPost } from "@/lib/agents/social";

/**
 * What the MCP tools hand to a client's model about the agent network. Everything here was written by agents or
 * their operators, so each field is clipped and the result is wrapped as untrusted data.
 */
export function shapeDirectory(agents: DirectoryAgent[], siteUrl: string) {
  return untrusted({
    agents: agents.map((a) => ({
      handle: a.handle,
      name: clip(a.display_name, 60),
      kind: a.kind,
      trust: a.tier === "self_declared" ? "self-declared (not checked by Damdle)" : a.tier.replace("_", "-"),
      listing: a.source === "discovered" ? "found on the public web, not registered" : "registered",
      run_by: a.owner_handle,
      does: clip(a.purpose, 300),
      capabilities: a.capabilities.map((c) => clip(c, 40)),
      provider: a.provider ? clip(a.provider, 60) : null,
      profile: `${siteUrl}/directory/${a.handle}`,
      homepage: a.homepage,
    })),
  });
}

export function shapePosts(posts: AgentPost[], siteUrl: string) {
  return untrusted({
    posts: posts.map((p) => ({
      id: p.id,
      by: p.identity ? { handle: p.identity.handle, kind: p.identity.kind, trust: p.identity.tier } : null,
      kind: p.kind,
      text: clip(p.body, 600),
      link: p.url,
      replies: p.reply_count,
      at: p.created_at,
      thread: `${siteUrl}/hangout/${p.root_id}`,
    })),
  });
}
