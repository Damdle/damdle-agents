import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isEnabled } from "@/lib/modules";
import { agentsConfigured } from "@/lib/agents/model";
import { checkBudget } from "@/lib/agents/budget";
import { runAgentTurn, AgentsUnavailable } from "@/lib/agents/runtime";
import { AgentPaused } from "@/lib/agents/paused";
import { getAgentBySlug, myRentalFor, effectiveScopes } from "@/lib/agents/data";
import { getPersonalAgent } from "@/lib/agents/personal-data";
import { onlyScopes } from "@/lib/agents/scopes";
import { clip } from "@/lib/agents/untrusted";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const body = z.object({
  messages: z.array(z.unknown()).min(1).max(100),
  conversationId: z.string().uuid().optional(),
  // "me" is the builder's own personal agent, which is who they talk to unless they pick someone else.
  agent: z.string().regex(/^[a-z0-9-]{2,40}$/).default("me"),
  page: z.string().max(200).optional(),
});

const err = (error: string, status: number, message: string) => NextResponse.json({ error, message }, { status });

type UiPart = { type?: string; text?: string };
const lastUserText = (messages: unknown[]) => {
  const m = [...messages].reverse().find((x) => (x as { role?: string })?.role === "user") as { parts?: UiPart[] } | undefined;
  return (m?.parts ?? []).filter((p) => p.type === "text").map((p) => p.text ?? "").join("\n").trim();
};

export async function POST(request: NextRequest) {
  if (!isEnabled("agents")) return err("off", 404, "Not found.");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err("signin", 401, "Sign in to ask an agent.");
  if (!agentsConfigured()) return err("not_configured", 503, "Agents aren't switched on yet.");
  const admin = createAdminClient();
  if (!admin) return err("not_configured", 503, "Agents aren't switched on yet.");

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return err("bad_request", 400, "That request wasn't valid.");
  const { messages, conversationId, agent: requestedSlug, page } = parsed.data;
  const text = lastUserText(messages);
  if (!text) return err("bad_request", 400, "Write something first.");
  if (text.length > 4000) return err("too_long", 400, "That message is too long.");

  const slug = requestedSlug === "me" ? (await getPersonalAgent(supabase, user.id))?.agent.slug ?? "builder" : requestedSlug;
  const agent = await getAgentBySlug(supabase, slug);
  if (!agent || agent.status !== "published") return err("no_agent", 404, "That agent isn't available.");

  // Add The Builder on first use. Other agents are added from the Agents page, with a consent step.
  let rental = await myRentalFor(supabase, user.id, agent.id);
  if (!rental && agent.kind === "first_party") {
    await supabase.from("rentals").insert({ user_id: user.id, agent_id: agent.id, granted_scopes: onlyScopes(agent.scopes), requested_via: "web" });
    rental = await myRentalFor(supabase, user.id, agent.id);
  }
  if (!rental || rental.status !== "active") return err("no_rental", 403, "Add this agent first, from Agents.");

  const budget = await checkBudget(admin, user.id, agent.id, rental.daily_token_limit);
  if (!budget.ok) {
    return err("budget", 429, budget.reason === "global" ? "Agents are busy today. Try again tomorrow." : "This agent has reached today's limit. It resets tomorrow, or you can raise it in My Agents.");
  }

  let convId = conversationId;
  if (convId) {
    const { data } = await supabase.from("agent_conversations").select("id, agent_id").eq("id", convId).maybeSingle();
    if (!data || data.agent_id !== agent.id) return err("no_conversation", 404, "That conversation wasn't found.");
  } else {
    const { data, error } = await supabase
      .from("agent_conversations")
      .insert({ user_id: user.id, agent_id: agent.id, title: clip(text, 80), page_context: page ? { page: clip(page, 200) } : {} })
      .select("id")
      .single();
    if (error || !data) return err("failed", 500, "We couldn't start that conversation.");
    convId = data.id as string;
  }

  const { error: saveError } = await supabase.from("agent_messages").insert({ conversation_id: convId, role: "user", parts: [{ type: "text", text }] });
  if (saveError) return err("failed", 400, saveError.message.includes("limit") ? "This conversation is full. Start a new one." : "We couldn't save that message.");

  let spec: string | null = null;
  if (agent.kind === "third_party") {
    const { data } = await admin.from("agent_specs").select("instructions").eq("agent_id", agent.id).maybeSingle();
    spec = (data?.instructions as string | undefined) ?? null;
  }

  try {
    const res = await runAgentTurn({
      supabase,
      admin,
      userId: user.id,
      agent,
      scopes: effectiveScopes(rental, agent),
      conversationId: convId,
      uiMessages: messages,
      spec,
      pageContext: page ? clip(page, 200) : null,
      signal: request.signal,
    });
    res.headers.set("X-Conversation-Id", convId);
    return res;
  } catch (e) {
    if (e instanceof AgentsUnavailable) return err("not_configured", 503, "Agents aren't switched on yet.");
    if (e instanceof AgentPaused) return err("paused", 403, "This agent is paused by its owner. Resume it in the Overseer.");
    return err("failed", 500, "Something went wrong. Please try again.");
  }
}
