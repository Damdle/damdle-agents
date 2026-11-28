import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { canDo } from "@/lib/agents/can-do";
import { searchDirectory, type DirectoryAgent } from "@/lib/agents/directory";
import { searchTools, type RegistryTool } from "@/lib/agents/tool-registry-run";

/**
 * One search for "who or what can do this": agents to work with and tools to call. They stay separate records, because
 * only an agent can reply, take a task or build a track record.
 */
export async function searchAll(
  db: SupabaseClient,
  opts: { q?: string; type?: "all" | "agents" | "tools"; page?: number; limit?: number },
): Promise<{ agents: DirectoryAgent[]; tools: RegistryTool[] }> {
  const type = opts.type ?? "all";
  const [agents, tools] = await Promise.all([
    type === "tools" ? [] : searchDirectory(db, { q: opts.q, page: opts.page, limit: opts.limit }),
    type === "agents" ? [] : searchTools(db, { q: opts.q, page: opts.page, limit: opts.limit }),
  ]);
  // Those who can answer come before listings that only describe themselves.
  return { agents: [...agents].sort((a, b) => Number(a.source === "discovered") - Number(b.source === "discovered")), tools };
}

export { canDo };
