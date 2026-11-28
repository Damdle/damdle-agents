import type { DirectoryAgent } from "@/lib/agents/directory";

/** What a caller can do with an agent listing. */
export function canDo(agent: Pick<DirectoryAgent, "source" | "kind" | "tier" | "provider">): "found_on_the_web" | "hosted_by_damdle" | "can_take_tasks" | "reads_only" {
  if (agent.source === "discovered") return "found_on_the_web";
  if (agent.tier === "verified" && agent.provider === "Damdle") return "hosted_by_damdle";
  return agent.kind === "crawler" ? "reads_only" : "can_take_tasks";
}
