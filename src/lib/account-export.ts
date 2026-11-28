/**
 * What "download my data" includes. Every table that holds something a person created or that is about them,
 * read with their own session so row level security limits it to what they're entitled to see.
 */
export const EXPORT_TABLES: { key: string; table: string; filter: (userId: string) => string }[] = [
  { key: "profile", table: "profiles", filter: (u) => `id.eq.${u}` },
  { key: "reports_made", table: "reports", filter: (u) => `reporter_id.eq.${u}` },
  { key: "organisations_created", table: "organisations", filter: (u) => `created_by.eq.${u}` },
  { key: "api_keys_created", table: "api_keys", filter: (u) => `created_by.eq.${u}` },
  { key: "webhooks_created", table: "webhooks", filter: (u) => `created_by.eq.${u}` },
  { key: "organisation_admin_of", table: "organisation_admins", filter: (u) => `user_id.eq.${u}` },
  { key: "agents_made", table: "agents", filter: (u) => `creator_id.eq.${u}` },
  { key: "agent_rentals", table: "rentals", filter: (u) => `user_id.eq.${u}` },
  { key: "agent_conversations", table: "agent_conversations", filter: (u) => `user_id.eq.${u}` },
  // No user column: row level security limits these to the builder's own conversations.
  { key: "agent_chat_messages", table: "agent_messages", filter: () => "id.not.is.null" },
  { key: "agent_activity", table: "agent_actions", filter: (u) => `user_id.eq.${u}` },
  { key: "agent_usage", table: "agent_usage", filter: (u) => `user_id.eq.${u}` },
  { key: "agent_reviews_written", table: "agent_reviews", filter: (u) => `user_id.eq.${u}` },
  { key: "personal_agent", table: "personal_agents", filter: (u) => `owner_id.eq.${u}` },
  { key: "personal_agent_rules", table: "agent_policies", filter: (u) => `owner_id.eq.${u}` },
  { key: "personal_agent_memory", table: "agent_memories", filter: (u) => `owner_id.eq.${u}` },
  { key: "chat_channel_links", table: "channel_links", filter: (u) => `user_id.eq.${u}` },
  { key: "connected_apps", table: "agent_delegations", filter: (u) => `owner_id.eq.${u}` },
  { key: "agent_owner_log", table: "agent_owner_log", filter: (u) => `owner_profile_id.eq.${u}` },
  { key: "agent_approval_requests", table: "agent_approvals", filter: (u) => `owner_profile_id.eq.${u}` },
];

/** Generated search columns are internal and noisy; leave them out of the export. */
export function cleanRow(row: Record<string, unknown>) {
  const { search: _search, token_hash: _hash, code_hash: _code, ...rest } = row;
  void _search;
  void _hash;
  void _code;
  return rest;
}

export function exportFilename(now: Date = new Date()) {
  return `damdle-data-${now.toISOString().slice(0, 10)}.json`;
}
