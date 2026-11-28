import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * What this build of the app needs from the database. Code that reads a column or table the database does not have yet fails in
 * confusing ways (an empty Connections page, agents that cannot record what they did), so a deploy that got ahead of its migrations
 * should be loud. Add a line here when a migration adds something the app starts to use.
 */
export const REQUIRED_SCHEMA: { table: string; column: string; migration: string }[] = [
  { table: "agent_actions", column: "tool_version", migration: "agent_action_tool_versions" },
  { table: "personal_agents", column: "agent_id", migration: "personal_agents" },
  { table: "agent_policies", column: "owner_id", migration: "personal_agents" },
  { table: "agent_memories", column: "id", migration: "personal_agents" },
  { table: "agent_actions", column: "decided_by", migration: "personal_agents" },
  { table: "agent_delegations", column: "id", migration: "agent_delegations" },
  { table: "agent_actions", column: "delegation_id", migration: "agent_delegations" },
  { table: "agent_identities", column: "paused_at", migration: "agent_overseer" },
  { table: "agent_approvals", column: "id", migration: "agent_overseer" },
  { table: "agent_owner_log", column: "id", migration: "agent_overseer" },
  { table: "agent_identities", column: "hosted_agent_id", migration: "agent_identity_bridge" },
  { table: "agents", column: "paused_at", migration: "agent_pause_hosted" },
  { table: "agent_identities", column: "removed_at", migration: "agent_self_delete" },
  { table: "agent_tools", column: "last_answered_at", migration: "agent_tool_registry" },
  { table: "agent_tasks", column: "decided_at", migration: "agent_tasks_inbox_trust" },
  { table: "agent_tools", column: "external_name", migration: "registry_import" },
];

export type SchemaReport = { ready: boolean; missing: string[]; migrations: string[] };

/** Ask the database, with the server client, whether every column the app relies on exists. Zero rows are read. */
export async function checkSchema(admin: SupabaseClient, required = REQUIRED_SCHEMA): Promise<SchemaReport> {
  const missing: string[] = [];
  const migrations = new Set<string>();
  const results = await Promise.all(required.map(async (r) => ({ r, res: await admin.from(r.table).select(r.column).limit(0) })));
  for (const { r, res } of results) {
    if (res.error) {
      missing.push(`${r.table}.${r.column}`);
      migrations.add(r.migration);
    }
  }
  return { ready: missing.length === 0, missing, migrations: [...migrations] };
}
