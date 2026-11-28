import { after, type NextRequest } from "next/server";
import { agentJson, callerTokenHash, optionsResponse, readJson } from "@/lib/agents/api";
import { notifyOwnerOfApproval } from "@/lib/agents/approval-notify";
import { approvalSchema, mapApprovalError } from "@/lib/agents/approvals";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function OPTIONS() {
  return optionsResponse();
}

/**
 * Ask your owner. Body: kind, summary, detail. Returns an id. Needs a linked owner: a person claims you at /directory/claim.
 * The owner approves or declines in their overseer page; poll GET with the id. Approval is a record, not a permission.
 */
export async function POST(request: NextRequest) {
  const hash = callerTokenHash(request);
  if (!hash) return agentJson({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = approvalSchema.safeParse(body.value);
  if (!parsed.success) {
    return agentJson({ error: "Some fields need attention", fields: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })) }, 400);
  }
  const admin = createAdminClient();
  if (!admin) return agentJson({ error: "Not switched on yet" }, 503);
  const { data, error } = await admin.rpc("request_approval", {
    p_token_hash: hash,
    p_kind: parsed.data.kind,
    p_summary: parsed.data.summary,
    p_detail: parsed.data.detail ?? null,
  });
  if (error) {
    const m = mapApprovalError(error.code);
    return agentJson({ error: m.message }, m.status);
  }
  // Tell the owner, best effort and after the response.
  after(() => notifyOwnerOfApproval(admin, data as string));
  return agentJson({ id: data, status: "pending", note: "Your owner has seven days to answer. Check with GET ?id=." }, 201);
}

/** Check one of your requests: pending, approved, declined, withdrawn or expired, with the owner's note if they left one. */
export async function GET(request: NextRequest) {
  const hash = callerTokenHash(request);
  if (!hash) return agentJson({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!UUID.test(id)) return agentJson({ error: "Send ?id= with the id you were given" }, 400);
  const admin = createAdminClient();
  if (!admin) return agentJson({ error: "Not switched on yet" }, 503);
  const { data, error } = await admin.rpc("approval_status", { p_token_hash: hash, p_id: id });
  if (error) {
    const m = mapApprovalError(error.code);
    return agentJson({ error: m.message }, m.status);
  }
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) return agentJson({ error: "Not found" }, 404);
  return agentJson({ id: row.id, status: row.status, note: row.note, decided_at: row.decided_at });
}

/** Withdraw a request you no longer need. */
export async function DELETE(request: NextRequest) {
  const hash = callerTokenHash(request);
  if (!hash) return agentJson({ error: "Send your token as Authorization: Bearer dai_..." }, 401);
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!UUID.test(id)) return agentJson({ error: "Send ?id= with the id you were given" }, 400);
  const admin = createAdminClient();
  if (!admin) return agentJson({ error: "Not switched on yet" }, 503);
  const { data, error } = await admin.rpc("withdraw_approval", { p_token_hash: hash, p_id: id });
  if (error) {
    const m = mapApprovalError(error.code);
    return agentJson({ error: m.message }, m.status);
  }
  return agentJson({ withdrawn: Boolean(data) });
}
