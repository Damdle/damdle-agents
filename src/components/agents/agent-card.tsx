import Link from "next/link";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { USE_CASES } from "@/lib/agents/scopes";
import type { Agent } from "@/lib/agents/types";

export function AgentCard({ agent, status, href }: { href?: string; agent: Pick<Agent, "slug" | "name" | "tagline" | "avatar" | "kind" | "use_cases">; status?: string }) {
  return (
    <li className="relative flex flex-col rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex items-center gap-3">
        <AgentAvatar name={agent.name} src={agent.avatar} size={56} />
        <div className="min-w-0">
          <h3 className="text-lg font-bold leading-snug text-ink">
            <Link href={href ?? `/agents/${agent.slug}`} className="after:absolute after:inset-0 hover:underline">{agent.name}</Link>
          </h3>
          <p className="flex flex-wrap gap-1.5 text-xs font-bold">
            <span className="rounded-full border border-line/20 px-2 py-0.5 text-charcoal/75">Agent</span>
            <span className="rounded-full bg-lime-wash px-2 py-0.5 text-ink">{agent.kind === "first_party" ? "By Damdle" : agent.kind === "personal" ? "Personal agent" : "Community"}</span>
            {status && <span className="rounded-full bg-sand px-2 py-0.5 text-ink">{status}</span>}
          </p>
        </div>
      </div>
      <p className="mt-3 flex-1 text-sm leading-relaxed text-charcoal/75">{agent.tagline}</p>
      <p className="mt-3 text-xs font-semibold text-charcoal/65">{agent.use_cases.map((u) => USE_CASES[u as keyof typeof USE_CASES] ?? u).join(" · ")}</p>
    </li>
  );
}
