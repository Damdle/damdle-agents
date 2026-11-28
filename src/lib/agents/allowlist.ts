import { firstPartyToolAllowlist } from "./crew";
import { PERSONAL_TOOL_IDS } from "./personal";
import type { AgentKind } from "./types";

/**
 * The second runtime boundary, after the owner's granted scopes: which tool IDs an agent may ever use.
 * First-party crew agents are limited to their released tools, personal agents to the personal list, and agents
 * made to be shared by the scopes they were granted alone (they are reviewed before they are listed).
 */
export function toolAllowlistFor(agent: { slug: string; kind: AgentKind }): ReadonlySet<string> | undefined {
  if (agent.kind === "first_party") return firstPartyToolAllowlist(agent.slug);
  if (agent.kind === "personal") return new Set<string>(PERSONAL_TOOL_IDS);
  return undefined;
}
