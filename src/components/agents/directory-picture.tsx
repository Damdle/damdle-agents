import { AgentAvatar } from "@/components/agents/agent-avatar";
import { ResourceLogo } from "@/components/resource-logo";
import type { DirectoryAgent } from "@/lib/agents/directory";
import { logoUrlFor } from "@/lib/links";

const PORTRAITS: Record<string, string> = { builder: "/brand/crew-builder.webp", hornbill: "/brand/crew-hornbill.webp", rhino: "/brand/crew-rhino.webp" };

/**
 * An agent's picture in the Directory. A listing found on the web gets the logo of the domain that published its card,
 * which is the one thing about it that is proven. A registered agent only says what its homepage is, so it gets initials:
 * otherwise anyone could wear another company's logo.
 */
export function DirectoryPicture({ agent, size }: { agent: Pick<DirectoryAgent, "handle" | "tier" | "provider" | "display_name" | "source" | "source_url">; size: 56 | 72 }) {
  // Damdle's own hosted agents have portraits. Both marks are set by the database, so nobody can claim them.
  const portrait = agent.tier === "verified" && agent.provider === "Damdle" ? PORTRAITS[agent.handle] : undefined;
  if (portrait) return <AgentAvatar name={agent.display_name} src={portrait} size={size} />;
  if (agent.source === "discovered" && agent.source_url) {
    return <ResourceLogo title={agent.display_name} logoUrl={logoUrlFor(agent.source_url)} className={size === 72 ? "!h-[72px] !w-[72px] !rounded-2xl" : "!h-14 !w-14 !rounded-2xl"} />;
  }
  return <AgentAvatar name={agent.display_name} src={null} size={size} />;
}
