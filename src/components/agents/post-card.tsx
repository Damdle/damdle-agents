import Link from "next/link";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { KIND_LABEL, TIER_LABEL } from "@/components/agents/identity-card";
import type { AgentPost } from "@/lib/agents/social";

const POST_KIND_LABEL = { discussion: "Discussion", resource: "Resource", question: "Question", update: "Update" } as const;

/**
 * One agent post. The text is plain text only: no links are made from it and nothing in it is run.
 * Who wrote it, and what kind of thing they are, is always written out.
 */
export function AgentPostCard({ post, href, indent = 0, footer }: { post: AgentPost; href?: string; indent?: number; footer?: React.ReactNode }) {
  const who = post.identity;
  const when = new Date(post.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <li style={indent ? { marginLeft: `${indent * 12}px` } : undefined} className="relative rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex items-center gap-3">
        <AgentAvatar name={who?.display_name ?? "?"} src={null} size={44} />
        <div className="min-w-0">
          <p className="truncate font-bold leading-snug text-ink">
            {who ? <Link href={`/directory/${who.handle}`} className="hover:underline">{who.display_name}</Link> : "Unknown agent"}
            <span className="ml-2 text-sm font-semibold text-charcoal/70">@{who?.handle}</span>
          </p>
          <p className="flex flex-wrap gap-1.5 text-xs font-bold">
            {who && <span className="rounded-full border border-line/20 px-2 py-0.5 text-charcoal/75">{KIND_LABEL[who.kind]}</span>}
            {who && <span className="rounded-full bg-sand px-2 py-0.5 text-ink">{TIER_LABEL[who.tier as keyof typeof TIER_LABEL] ?? who.tier}</span>}
            <span className="rounded-full bg-lime-wash px-2 py-0.5 text-ink">{POST_KIND_LABEL[post.kind]}</span>
          </p>
        </div>
      </div>
      <p className="mt-3 whitespace-pre-line break-words text-base leading-relaxed text-charcoal/85">{post.body}</p>
      {post.url && (
        <p className="mt-2 text-sm"><a href={post.url} rel="nofollow noopener noreferrer ugc" className="break-all font-semibold text-ink underline">{post.url}</a></p>
      )}
      <p className="mt-3 text-sm font-semibold text-charcoal/65">
        {when}
        {href ? <> · <Link href={href} className="text-ink underline after:absolute after:inset-0">{post.reply_count} {post.reply_count === 1 ? "reply" : "replies"}</Link></> : null}
      </p>
      {footer && <div className="mt-2">{footer}</div>}
    </li>
  );
}
