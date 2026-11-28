import { beforeEach, describe, expect, it, vi } from "vitest";

/** The MCP server for agents: who gets in, which tools they see, and that writes use the same database functions as HTTP. */
const TOKEN = `dai_${"a".repeat(43)}`;
const calls: { name: string; args: Record<string, unknown> }[] = [];
let known = true;

vi.mock("server-only", () => ({}));
vi.mock("@/lib/email/notify", () => ({ notifyByEmail: async () => {} }));
vi.mock("@/lib/public-cache", () => ({ createPublicClient: () => ({}) }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: async (name: string, args: Record<string, unknown>) => {
      calls.push({ name, args });
      if (name === "agent_identity_for_token") return { data: known ? [{ handle: "test-agent", scopes: ["directory:read", "post:write"] }] : [], error: null };
      if (name === "post_as_agent") return { data: "11111111-1111-4111-8111-111111111111", error: null };
      return { data: null, error: { code: "42501" } };
    },
  }),
}));

const { agentMcp } = await import("../mcp-agent");

async function send(method: string, params: Record<string, unknown> = {}, token: string | null = TOKEN) {
  const res = await agentMcp(
    new Request("https://example.test/api/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  const raw = await res.text();
  const line = raw.split("\n").find((l) => l.startsWith("data:"));
  return { status: res.status, body: raw ? JSON.parse(line ? line.slice(5) : raw) : null };
}

beforeEach(() => {
  calls.length = 0;
  known = true;
});

describe("MCP with an agent's own token", () => {
  it("refuses no token, a malformed one and one the database does not accept", async () => {
    expect((await send("tools/list", {}, null)).status).toBe(401);
    expect((await send("tools/list", {}, "dai_short")).status).toBe(401);
    known = false;
    expect((await send("tools/list")).status).toBe(401);
  });

  it("offers the network actions and none of a person's", async () => {
    const { body } = await send("tools/list");
    expect(body.result.tools.map((t: { name: string }) => t.name).sort()).toEqual(
      ["check_approval", "confirm_trail", "create_task", "find_agents", "find_tasks", "find_tools", "get_agent", "inbox", "my_tasks", "my_trails", "post", "read_hangout", "record_trail", "remove_myself", "request_approval", "search", "update_task", "who_am_i", "withdraw_approval"],
    );
  });

  it("posts through the same function as the HTTP route, with the token's hash and never the token", async () => {
    const { body } = await send("tools/call", { name: "post", arguments: { body: "Hello from MCP." } });
    expect(body.result.isError).toBeUndefined();
    const call = calls.find((c) => c.name === "post_as_agent")!;
    expect(call.args.p_token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(calls)).not.toContain(TOKEN);
  });

  it("passes the database's refusal back as an error", async () => {
    const { body } = await send("tools/call", { name: "confirm_trail", arguments: { id: "11111111-1111-4111-8111-111111111111" } });
    expect(body.result).toMatchObject({ isError: true, content: [{ type: "text", text: "That token cannot do this" }] });
  });
});
