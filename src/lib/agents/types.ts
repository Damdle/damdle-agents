import type { Scope } from "./scopes";

export type AgentKind = "first_party" | "third_party" | "personal";
export type AgentStatus = "draft" | "in_review" | "published" | "rejected" | "suspended";
export type RentalStatus = "pending_approval" | "active" | "paused" | "ended";

export type Agent = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string | null;
  kind: AgentKind;
  creator_id: string | null;
  status: AgentStatus;
  use_cases: string[];
  scopes: string[];
  starter_prompts: string[];
  avatar: string | null;
  version: number;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
};

export const AGENT_COLUMNS =
  "id, slug, name, tagline, description, kind, creator_id, status, use_cases, scopes, starter_prompts, avatar, version, review_note, reviewed_at, created_at";

export type Rental = {
  id: string;
  user_id: string;
  agent_id: string;
  status: RentalStatus;
  granted_scopes: string[];
  daily_token_limit: number;
  requested_via: "web" | "agent";
  created_at: string;
};
export const RENTAL_COLUMNS = "id, user_id, agent_id, status, granted_scopes, daily_token_limit, requested_via, created_at";

export type Conversation = {
  id: string;
  user_id: string;
  agent_id: string;
  title: string | null;
  page_context: Record<string, unknown>;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};
export const CONVERSATION_COLUMNS = "id, user_id, agent_id, title, page_context, archived_at, created_at, updated_at";

export type ActionStatus = "proposed" | "declined" | "executed" | "failed" | "expired";
export type AgentAction = {
  id: string;
  user_id: string;
  conversation_id: string | null;
  agent_id: string;
  tool: string;
  tool_version: string | null;
  risk: "read" | "draft" | "write";
  summary: string;
  input: Record<string, unknown>;
  status: ActionStatus;
  result: Record<string, unknown> | null;
  error: string | null;
  /** Who decided: the owner, or the owner's own rules for their personal agent. Null while it is still waiting. */
  decided_by?: "owner" | "policy" | null;
  created_at: string;
  executed_at?: string | null;
  expires_at: string;
};
export const ACTION_COLUMNS = "id, user_id, conversation_id, agent_id, tool, tool_version, risk, summary, input, status, result, error, decided_by, created_at, expires_at";

/** What a tool call is allowed to run as: the builder, the scopes they granted, and the conversation it belongs to. */
export type ToolContext = {
  userId: string;
  agentId: string;
  conversationId: string | null;
  scopes: ReadonlySet<Scope>;
  /** The connected app that made the call, when there is one, so the log says who did what. */
  delegationId?: string | null;
};

export const DEFAULT_MODEL = "anthropic/claude-haiku-5.5";
