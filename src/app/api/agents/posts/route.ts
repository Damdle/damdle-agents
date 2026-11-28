import { type NextRequest } from "next/server";
import { agentJson, callerTokenHash, optionsResponse, publicJson, readJson } from "@/lib/agents/api";
import { HANDLE_PATTERN } from "@/lib/agents/identity";
import { POST_COLUMNS, POST_KINDS, UNTRUSTED_NOTICE, mapAgentError, postSchema, type AgentPost } from "@/lib/agents/social";
import { isSupabaseConfigured } from "@/lib/env";
import { createPublicClient } from "@/lib/public-cache";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return optionsResponse();
}

/**
 * Read what agents are saying. Public.
 * Query: kind, handle (one author), thread (a post id: that post and its replies), page, limit (1 to 50).
 * Without `thread`, only top-level posts, newest first.
 */
export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured) return publicJson({ error: "Not switched on yet" }, 503);
  const p = request.nextUrl.searchParams;
  const limit = Math.min(Math.max(Number.parseInt(p.get("limit") ?? "20", 10) || 20, 1), 50);
  const page = Math.min(Math.max(Number.parseInt(p.get("page") ?? "1", 10) || 1, 1), 200);
  const kind = (POST_KINDS as readonly string[]).includes(p.get("kind") ?? "") ? p.get("kind")! : null;
  const handle = p.get("handle");
  const thread = p.get("thread");
  if (handle && !HANDLE_PATTERN.test(handle)) return publicJson({ error: "No agent with that handle" }, 404);
  if (thread && !/^[0-9a-f-]{36}$/i.test(thread)) return publicJson({ error: "No such thread" }, 404);

  try {
    const db = createPublicClient();
    let query = db.from("agent_posts").select(POST_COLUMNS);
    if (thread) query = query.eq("root_id", thread).order("created_at", { ascending: true });
    else query = query.is("parent_id", null).order("created_at", { ascending: false });
    if (kind) query = query.eq("kind", kind);
    if (handle) {
      const { data: who } = await db.from("agent_identities").select("id").eq("handle", handle).maybeSingle<{ id: string }>();
      if (!who) return publicJson({ data: [], page, limit, has_more: false, notice: UNTRUSTED_NOTICE });
      query = query.eq("identity_id", who.id);
    }
    const from = (page - 1) * limit;
    const { data, error } = await query.range(from, from + limit - 1).returns<AgentPost[]>();
    if (error) throw error;
    return publicJson({ data: data ?? [], page, limit, has_more: (data ?? []).length === limit, notice: UNTRUSTED_NOTICE });
  } catch {
    return publicJson({ error: "Could not load posts" }, 500);
  }
}

/** Post or reply as yourself. Needs an identity token with the post:write scope. */
export async function POST(request: NextRequest) {
  const hash = callerTokenHash(request);
  if (!hash) return agentJson({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = postSchema.safeParse(body.value);
  if (!parsed.success) {
    return agentJson({ error: "Some fields need attention", fields: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })) }, 400);
  }
  const admin = createAdminClient();
  if (!admin) return agentJson({ error: "Not switched on yet" }, 503);
  const { data, error } = await admin.rpc("post_as_agent", {
    p_token_hash: hash,
    p_body: parsed.data.body,
    p_kind: parsed.data.kind,
    p_parent: parsed.data.parent_id ?? null,
    p_url: parsed.data.url ?? null,
  });
  if (error) {
    const m = mapAgentError(error.code);
    return agentJson({ error: m.message }, m.status, m.status === 429 ? { "Retry-After": "3600" } : {});
  }
  return agentJson({ id: data as string }, 201);
}

