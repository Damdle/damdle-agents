import { describe, expect, it, vi } from "vitest";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";

vi.mock("server-only", () => ({}));
import { runAgentTurn, AgentsUnavailable } from "../runtime";
import { AgentPaused, assertNotPaused } from "../paused";
import { SCOPE_LIST } from "../scopes";

const base = {
  supabase: {} as never,
  userId: "u",
  agent: { id: "a", slug: "builder", kind: "first_party" as const },
  scopes: [],
  conversationId: "c",
  uiMessages: [{ id: "1", role: "user", parts: [{ type: "text", text: "hello" }] }],
};

describe("runAgentTurn", () => {
  it("fails closed without the admin client", async () => {
    await expect(runAgentTurn({ ...base, admin: null })).rejects.toBeInstanceOf(AgentsUnavailable);
  });

  it("refuses a paused agent before doing anything", async () => {
    let touched = false;
    const admin = {
      from: (table: string) => {
        if (table !== "agents") touched = true;
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { paused_at: "2026-11-24T00:00:00Z" }, error: null }) }) }) };
      },
    } as never;
    await expect(runAgentTurn({ ...base, admin })).rejects.toBeInstanceOf(AgentPaused);
    expect(touched).toBe(false);
  });

  it("streams a reply, saves it and records usage", async () => {
    const inserts: Record<string, unknown[]> = {};
    const admin = {
      from: (table: string) => ({
        insert: async (row: unknown) => {
          (inserts[table] ??= []).push(row);
          return { error: null };
        },
        update: () => ({ eq: async () => ({ error: null }) }),
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { paused_at: null }, error: null }) }) }),
      }),
    } as never;
    const model = new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: "text-start", id: "t" },
            { type: "text-delta", id: "t", delta: "Hi there" },
            { type: "text-end", id: "t" },
            { type: "finish", finishReason: { unified: "stop", raw: "stop" }, usage: { inputTokens: { total: 12 }, outputTokens: { total: 4 } } },
          ],
        }),
      }),
    } as never);
    const res = await runAgentTurn({ ...base, scopes: SCOPE_LIST, admin, model });
    const body = await res.text();
    expect(body).toContain("Hi there");
    expect(model.doStreamCalls[0]?.providerOptions).toMatchObject({ gateway: { zeroDataRetention: true } });
    expect(model.doStreamCalls[0]?.tools?.map((tool) => tool.name).sort()).toEqual([
      "find_tools", "search_agents",
    ].sort());
    await new Promise((r) => setTimeout(r, 20));
    expect(inserts.agent_messages?.length).toBe(1);
  });
});

describe("assertNotPaused", () => {
  const client = (result: { data: unknown; error: unknown }) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => result }) }) }) }) as never;

  it("lets a running agent through", async () => {
    await expect(assertNotPaused(client({ data: { paused_at: null }, error: null }), "a")).resolves.toBeUndefined();
  });

  it("stops a paused agent", async () => {
    await expect(assertNotPaused(client({ data: { paused_at: "2026-11-24T00:00:00Z" }, error: null }), "a")).rejects.toBeInstanceOf(AgentPaused);
  });

  it("refuses when the check itself fails, because an agent that cannot be shown to be running is not run", async () => {
    await expect(assertNotPaused(client({ data: null, error: { message: "boom" } }), "a")).rejects.toThrow(/check whether/);
  });
});
