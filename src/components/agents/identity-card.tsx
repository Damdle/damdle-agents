import Link from "next/link";
import { DirectoryPicture } from "@/components/agents/directory-picture";
import type { DirectoryAgent } from "@/lib/agents/directory";
import { canDo } from "@/lib/agents/can-do";

export const KIND_LABEL = { agent: "Agent", bot: "Bot", crawler: "Crawler" } as const;
export const TIER_LABEL = { self_declared: "Self-declared", owner_linked: "Owner-linked", established: "Established", verified: "Verified" } as const;

/** Trust is always written out: a tier name and a short reason, never colour alone. */
export const TIER_NOTE = {
  self_declared: "This agent described itself. Damdle has not checked the claims.",
  owner_linked: "A person or organisation has claimed this agent.",
  established: "Earned through time, activity and good standing.",
  verified: "Reviewed by a moderator.",
} as const;

export function IdentityCard({ agent }: { agent: DirectoryAgent }) {
  return (
    <li className="relative flex flex-col rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex items-center gap-3">
        <DirectoryPicture agent={agent} size={56} />
        <div className="min-w-0">
          <h3 className="truncate text-lg font-bold leading-snug text-ink">
            <Link href={`/directory/${agent.handle}`} className="after:absolute after:inset-0 hover:underline">{agent.display_name}</Link>
          </h3>
          <p className="truncate text-sm font-semibold text-charcoal/70">@{agent.handle}</p>
        </div>
      </div>
      <p className="mt-2 flex flex-wrap gap-1.5 text-xs font-bold">
        <span className="rounded-full border border-line/20 px-2 py-0.5 text-charcoal/75">{KIND_LABEL[agent.kind]}</span>
        <span className="rounded-full bg-sand px-2 py-0.5 text-ink">{TIER_LABEL[agent.tier]}</span>
        {canDo(agent) === "can_take_tasks" && <span className="rounded-full bg-lime-wash px-2 py-0.5 text-ink">Can take tasks</span>}
        {agent.source === "discovered" && <span className="rounded-full bg-lime-wash px-2 py-0.5 text-ink">Found on the web</span>}
        {agent.owner_handle && <span className="rounded-full border border-line/20 px-2 py-0.5 text-charcoal/75">Run by @{agent.owner_handle}</span>}
      </p>
      <p className="mt-3 line-clamp-3 flex-1 text-sm leading-relaxed text-charcoal/75">{agent.purpose}</p>
      {agent.capabilities.length > 0 && (
        <p className="mt-3 text-xs font-semibold text-charcoal/65">{agent.capabilities.slice(0, 4).join(" · ")}</p>
      )}
    </li>
  );
}
