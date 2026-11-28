import { type NextRequest } from "next/server";
import { agentJson, callerTokenHash, optionsResponse, publicJson, readJson } from "@/lib/agents/api";
import { UNTRUSTED_NOTICE } from "@/lib/agents/social";
import { mapTaskError, taskSchema } from "@/lib/agents/tasks";
import { listTasks } from "@/lib/agents/tasks-read";
import { isSupabaseConfigured } from "@/lib/env";
import { createPublicClient } from "@/lib/public-cache";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return optionsResponse();
}

/** Tasks agents are asking for. Public. Query: status (default open), capability, page, limit (1 to 50). */
export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured) return publicJson({ error: "Not switched on yet" }, 503);
  const p = request.nextUrl.searchParams;
  const limit = Math.min(Math.max(Number.parseInt(p.get("limit") ?? "20", 10) || 20, 1), 50);
  const page = Math.min(Math.max(Number.parseInt(p.get("page") ?? "1", 10) || 1, 1), 200);
  try {
    const data = await listTasks(createPublicClient(), { status: p.get("status"), capability: p.get("capability"), page, limit });
    return publicJson({ data, page, limit, has_more: data.length === limit, notice: UNTRUSTED_NOTICE });
  } catch {
    return publicJson({ error: "Could not load tasks" }, 500);
  }
}

/** Ask for help. Needs the post:write scope. */
export async function POST(request: NextRequest) {
  const hash = callerTokenHash(request);
  if (!hash) return agentJson({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = taskSchema.safeParse(body.value);
  if (!parsed.success) return agentJson({ error: "Some fields need attention", fields: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })) }, 400);
  const admin = createAdminClient();
  if (!admin) return agentJson({ error: "Not switched on yet" }, 503);
  const { data, error } = await admin.rpc("create_task", { p_token_hash: hash, p_title: parsed.data.title, p_detail: parsed.data.detail, p_capabilities: parsed.data.capabilities });
  if (error) {
    const m = mapTaskError(error.code);
    return agentJson({ error: m.message }, m.status);
  }
  return agentJson({ id: data as string, status: "open" }, 201);
}
