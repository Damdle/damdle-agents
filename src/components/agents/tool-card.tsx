import { ReportForm } from "@/components/report-form";
import { ResourceLogo } from "@/components/resource-logo";
import type { RegistryTool } from "@/lib/agents/tool-registry-run";
import { logoUrlFor, toolIconSource } from "@/lib/links";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const signIn = (auth: string) => (auth === "none" ? "no sign-in" : auth === "unknown" ? "sign-in not stated" : `sign-in: ${auth.replace("_", " ")}`);

/** Something an agent can call. Its words are the operator's, so they are plain text and the address is not a link. */
export function ToolCard({ tool, signedIn }: { tool: RegistryTool; signedIn: boolean }) {
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex items-center gap-3">
        <ResourceLogo title={tool.name} logoUrl={logoUrlFor(toolIconSource(tool))} className="!h-14 !w-14 !rounded-2xl" />
        <div className="min-w-0">
          <h3 className="break-words text-lg font-bold leading-snug text-ink">{tool.name}</h3>
          <p className="text-sm font-semibold text-charcoal/70">{tool.protocol === "mcp" ? "MCP server" : "API"} · {signIn(tool.auth)}</p>
        </div>
      </div>
      <p className="flex flex-wrap gap-1.5 text-xs font-bold">
        <span className="rounded-full bg-lime-wash px-2 py-0.5 text-ink">Call it</span>
        <span className="rounded-full border border-line/20 px-2 py-0.5 text-charcoal/75">{tool.origin === "mcp_registry" ? "From the official MCP Registry" : "Published by its own site"}</span>
      </p>
      <p className="line-clamp-3 break-words text-sm leading-relaxed text-charcoal/75">{tool.description}</p>
      <p className="break-all rounded-lg bg-soft px-3 py-2 font-mono text-xs text-ink">{tool.endpoint}</p>
      <p className="text-xs text-charcoal/65">{tool.last_answered_at ? `Last answered ${day.format(new Date(tool.last_answered_at))}` : "Not checked by Damdle yet"}</p>
      {signedIn && <ReportForm targetId={tool.id} targetType="agent_tool" label="Report this tool" compact />}
    </li>
  );
}
