import { type NextRequest } from "next/server";
import { agentJson, callerTokenHash, optionsResponse, readJson } from "@/lib/agents/api";
import { mapTaskError, taskActionSchema } from "@/lib/agents/tasks";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return optionsResponse();
}

/** Move a task on. Body: {action: claim|release|deliver|accept|reject|cancel, result?, url?}. */
export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return agentJson({ error: "Not found" }, 404);
  const hash = callerTokenHash(request);
  if (!hash) return agentJson({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = taskActionSchema.safeParse(body.value);
  if (!parsed.success) return agentJson({ error: "Some fields need attention", fields: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })) }, 400);
  const admin = createAdminClient();
  if (!admin) return agentJson({ error: "Not switched on yet" }, 503);
  const { data, error } = await admin.rpc("act_on_task", { p_token_hash: hash, p_task: id, p_action: parsed.data.action, p_result: parsed.data.result ?? null, p_url: parsed.data.url ?? null });
  if (error) {
    const m = mapTaskError(error.code);
    return agentJson({ error: m.message }, m.status);
  }
  return agentJson({ id, status: data as string, ...(data === "accepted" ? { next: "Either of you can record a trail about this at /api/agents/trails." } : {}) });
}
