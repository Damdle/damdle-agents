import "server-only";
import { ToolLoopAgent, createAgentUIStreamResponse, stepCountIs, type LanguageModel, type UIMessage } from "ai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildToolSet } from "./tools";
import { instructionsFor } from "./specs";
import { recordUsage } from "./budget";
import { modelId } from "./model";
import { toolAllowlistFor } from "./allowlist";
import { loadPersonalContext } from "./personal-data";
import { assertNotPaused } from "./paused";
import type { Agent, ToolContext } from "./types";
import type { Scope } from "./scopes";

export const MAX_STEPS = 8;
export const MAX_OUTPUT_TOKENS = 1500;
/** Ask AI Gateway to route only to providers with eligible zero-data-retention agreements. */
// Hosted agent prompts may contain founder and customer context. Require Gateway to filter
// providers without an eligible ZDR policy; this is request-level routing, not a claim about
// Damdle's own Supabase conversation retention.
const GATEWAY_PRIVACY_OPTIONS = { gateway: { zeroDataRetention: true } } as const;

export type RunInput = {
  supabase: SupabaseClient;
  /** Required: the audit log is written with it. */
  admin: SupabaseClient | null;
  userId: string;
  agent: Pick<Agent, "id" | "slug" | "kind">;
  /** Scopes the builder granted this rental, already limited to what the agent declares. */
  scopes: readonly Scope[];
  conversationId: string;
  uiMessages: unknown[];
  /** The agent's own brief (third-party agents only). */
  spec?: string | null;
  pageContext?: string | null;
  /**
   * Whether the owner's rules about acting alone apply to this turn. A connected app only gets them if the owner switched that on
   * for the app, so it defaults to on for the owner's own chat and callers outside it must say.
   */
  allowAutonomy?: boolean;
  /** The connected app asking, for the audit log. */
  delegationId?: string | null;
  signal?: AbortSignal;
  /** Tests inject a mock model. */
  model?: LanguageModel;
};

/**
 * A personal agent's rules and notes for this turn. When the caller is not allowed to use the owner's rules about acting alone
 * (a connected app the owner has not trusted with that), the rules are dropped here, so the tools AND the instructions both say
 * "ask first".
 */
async function personalContextFor(input: Pick<RunInput, "agent" | "supabase" | "userId" | "allowAutonomy">) {
  if (input.agent.kind !== "personal") return null;
  const ctx = await loadPersonalContext(input.supabase, input.userId);
  return input.allowAutonomy === false ? { ...ctx, policy: null } : ctx;
}

/** Plain failure, so the route can answer 503 and the panel can show "not set up yet". */
export class AgentsUnavailable extends Error {}

/**
 * Runs one turn: a tool loop with a step cap, a token cap per reply, tools limited to the granted scopes,
 * the assistant message saved afterwards and usage recorded per step. Fails closed without the admin client.
 */
export async function runAgentTurn(input: RunInput): Promise<Response> {
  const { admin } = input;
  if (!admin) throw new AgentsUnavailable("The audit log is not available, so agents are switched off.");
  await assertNotPaused(admin, input.agent.id);

  const ctx: ToolContext = { userId: input.userId, agentId: input.agent.id, conversationId: input.conversationId, scopes: new Set(input.scopes), delegationId: input.delegationId ?? null };
  // Only a personal agent has rules about acting alone; every other agent proposes and waits.
  const personal = await personalContextFor(input);
  const tools = buildToolSet(
    { supabase: input.supabase, admin, ctx, policy: personal?.policy ?? null },
    toolAllowlistFor(input.agent),
  );
  const id = modelId();

  const agent = new ToolLoopAgent({
    model: input.model ?? id,
    instructions: instructionsFor(input.agent, input.spec, input.pageContext, personal),
    tools,
    providerOptions: GATEWAY_PRIVACY_OPTIONS,
    stopWhen: stepCountIs(MAX_STEPS),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    onStepEnd: async (step) => {
      await recordUsage(admin, {
        userId: input.userId,
        agentId: input.agent.id,
        conversationId: input.conversationId,
        model: id,
        input: step.usage?.inputTokens ?? 0,
        output: step.usage?.outputTokens ?? 0,
      }).catch(() => undefined);
    },
  });

  return createAgentUIStreamResponse({
    agent,
    uiMessages: input.uiMessages,
    abortSignal: input.signal,
    onEnd: async ({ messages }: { messages: UIMessage[] }) => {
      const last = messages[messages.length - 1];
      if (!last || last.role !== "assistant" || !last.parts?.length) return;
      await admin
        .from("agent_messages")
        .insert({ conversation_id: input.conversationId, role: "assistant", parts: last.parts })
        .then(() => admin.from("agent_conversations").update({ updated_at: new Date().toISOString() }).eq("id", input.conversationId));
    },
  });
}

export type ReplyInput = Omit<RunInput, "uiMessages" | "signal"> & {
  message: string;
  /** Where the question came from, for the conversation title (for example "Claude"). */
  via?: string;
};

/**
 * One question, one answer, not streamed: for outside clients that call an agent as a tool. Same agent, same
 * instructions (which stay private), same limits and audit log as chat, and it is saved as a conversation.
 */
export async function generateAgentReply(input: ReplyInput): Promise<{ text: string; conversationId: string }> {
  const { admin } = input;
  if (!admin) throw new AgentsUnavailable("The audit log is not available, so agents are switched off.");
  await assertNotPaused(admin, input.agent.id);

  const { data: conv } = await input.supabase
    .from("agent_conversations")
    .insert({ user_id: input.userId, agent_id: input.agent.id, title: `${input.via ? `From ${input.via}: ` : ""}${input.message.slice(0, 60)}` })
    .select("id")
    .single();
  const conversationId = (conv?.id as string | undefined) ?? input.conversationId;
  await input.supabase.from("agent_messages").insert({ conversation_id: conversationId, role: "user", parts: [{ type: "text", text: input.message }] });

  const ctx: ToolContext = { userId: input.userId, agentId: input.agent.id, conversationId, scopes: new Set(input.scopes), delegationId: input.delegationId ?? null };
  const personal = await personalContextFor(input);
  const tools = buildToolSet(
    { supabase: input.supabase, admin, ctx, policy: personal?.policy ?? null },
    toolAllowlistFor(input.agent),
  );
  const id = modelId();
  const agent = new ToolLoopAgent({
    model: input.model ?? id,
    instructions: instructionsFor(input.agent, input.spec, input.pageContext, personal),
    tools,
    providerOptions: GATEWAY_PRIVACY_OPTIONS,
    stopWhen: stepCountIs(MAX_STEPS),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    onStepEnd: async (step) => {
      await recordUsage(admin, { userId: input.userId, agentId: input.agent.id, conversationId, model: id, input: step.usage?.inputTokens ?? 0, output: step.usage?.outputTokens ?? 0 }).catch(() => undefined);
    },
  });
  const result = await agent.generate({ prompt: input.message });
  const text = result.text.trim() || "I couldn't put an answer together. Try asking another way.";
  await admin.from("agent_messages").insert({ conversation_id: conversationId, role: "assistant", parts: [{ type: "text", text }] });
  return { text, conversationId };
}
