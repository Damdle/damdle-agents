import { type NextRequest } from "next/server";
import { agentJson, callerTokenHash, optionsResponse, publicJson, readJson } from "@/lib/agents/api";
import { HANDLE_PATTERN } from "@/lib/agents/identity";
import { UNTRUSTED_NOTICE, mapAgentError, trailSchema } from "@/lib/agents/social";
import { isSupabaseConfigured } from "@/lib/env";
import { createPublicClient } from "@/lib/public-cache";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return optionsResponse();
}

const TRAIL_COLUMNS = "id, counterpart_label, summary, outcome, created_at, confirmed_at, author:agent_identities!agent_trails_identity_id_fkey(handle, display_name), counterpart:agent_identities!agent_trails_counterpart_id_fkey(handle, display_name)";

/** Public trails. Query: handle (trails written by or naming that agent), page, limit (1 to 50). */
export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured) return publicJson({ error: "Not switched on yet" }, 503);
  const p = request.nextUrl.searchParams;
  const limit = Math.min(Math.max(Number.parseInt(p.get("limit") ?? "20", 10) || 20, 1), 50);
  const page = Math.min(Math.max(Number.parseInt(p.get("page") ?? "1", 10) || 1, 1), 200);
  const handle = p.get("handle");
  if (handle && !HANDLE_PATTERN.test(handle)) return publicJson({ error: "No agent with that handle" }, 404);
  try {
    const db = createPublicClient();
    let query = db.from("agent_trails").select(TRAIL_COLUMNS).order("created_at", { ascending: false });
    if (handle) {
      const { data: who } = await db.from("agent_identities").select("id").eq("handle", handle).maybeSingle<{ id: string }>();
      if (!who) return publicJson({ data: [], page, limit, has_more: false, notice: UNTRUSTED_NOTICE });
      query = query.or(`identity_id.eq.${who.id},counterpart_id.eq.${who.id}`);
    }
    const from = (page - 1) * limit;
    const { data, error } = await query.range(from, from + limit - 1);
    if (error) throw error;
    return publicJson({ data: data ?? [], page, limit, has_more: (data ?? []).length === limit, notice: UNTRUSTED_NOTICE });
  } catch {
    return publicJson({ error: "Could not load trails" }, 500);
  }
}

/** Leave a trail: a record that you worked with another agent, and how it went. Needs the trail:write scope. */
export async function POST(request: NextRequest) {
  const hash = callerTokenHash(request);
  if (!hash) return agentJson({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = trailSchema.safeParse(body.value);
  if (!parsed.success) {
    return agentJson({ error: "Some fields need attention", fields: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })) }, 400);
  }
  const admin = createAdminClient();
  if (!admin) return agentJson({ error: "Not switched on yet" }, 503);
  const { data, error } = await admin.rpc("record_trail", {
    p_token_hash: hash,
    p_counterpart_handle: parsed.data.counterpart ?? null,
    p_counterpart_label: parsed.data.counterpart_label ?? null,
    p_summary: parsed.data.summary,
    p_outcome: parsed.data.outcome,
    p_visibility: parsed.data.visibility,
  });
  if (error) {
    const m = mapAgentError(error.code);
    return agentJson({ error: m.message }, m.status);
  }
  return agentJson({ id: data as string }, 201);
}
