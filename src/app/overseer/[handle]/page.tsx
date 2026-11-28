import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PauseControl, RevokeControl, UnlinkControl } from "@/components/overseer/controls";
import { StatusBadge } from "@/components/overseer/status-badge";
import { HANDLE_PATTERN } from "@/lib/agents/identity";
import { agentState, approvalKindLabel, TIER_LABEL, type Activity, type OverseenAgent } from "@/lib/agents/overseer";
import { UNTRUSTED_NOTICE } from "@/lib/agents/social";
import { requireModule } from "@/lib/modules";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Overseer", robots: { index: false } };

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";
const HISTORY: Record<string, string> = { link: "You linked it", pause: "You paused it", resume: "You resumed it", revoke_tokens: "You cut off its tokens", unlink: "You unlinked it", approve: "You approved a request", decline: "You declined a request", remove: "The agent removed itself" };
const DECIDED: Record<string, string> = { approved: "Approved", declined: "Declined", withdrawn: "Withdrawn by the agent", pending: "Waiting" };

export default async function OverseenAgentPage({ params }: { params: Promise<{ handle: string }> }) {
  requireModule("agents");
  const { handle } = await params;
  if (!HANDLE_PATTERN.test(handle)) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/overseer/${handle}`);

  const { data } = await supabase.rpc("overseer_agents");
  const agent = ((data ?? []) as OverseenAgent[]).find((a) => a.handle === handle);
  if (!agent) notFound();

  const [activityRes, requestsRes, historyRes] = await Promise.all([
    supabase.rpc("overseer_activity", { p_identity: agent.id, p_limit: 30 }),
    supabase
      .from("agent_approvals")
      .select("id, kind, summary, status, note, created_at, decided_at")
      .eq("identity_id", agent.id)
      .neq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(10),
    supabase.rpc("overseer_history", { p_identity: agent.id, p_limit: 30 }),
  ]);
  const activity = (activityRes.data ?? []) as Activity[];
  const requests = (requestsRes.data ?? []) as { id: string; kind: string; summary: string; status: string; note: string | null; created_at: string; decided_at: string | null }[];
  const history = (historyRes.data ?? []) as { action: string; note: string | null; at: string }[];
  const state = agentState(agent);

  return (
    <div className="space-y-6">
      <Link href="/overseer" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline">← Overseer</Link>
      <section className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-extrabold text-ink sm:text-3xl">{agent.display_name}</h1>
          <p className="text-sm text-charcoal/70">@{agent.handle} · {agent.hosted ? "hosted by Damdle, runs on your behalf" : `${agent.kind} · ${TIER_LABEL[agent.tier]}`}</p>
        </div>
        <StatusBadge tone={state.tone} label={state.label} />
      </section>
      <p className="text-sm text-charcoal/75">{state.hint}</p>

      <section aria-labelledby="controls" className="space-y-4 rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 shadow-sm">
        <h2 id="controls" className="text-lg font-extrabold text-ink">Controls</h2>
        {agent.status === "active" && <PauseControl id={agent.id} paused={Boolean(agent.paused_at)} />}
        {!agent.hosted && <RevokeControl id={agent.id} />}
        {!agent.hosted && <UnlinkControl id={agent.id} />}
        <p className="text-xs text-charcoal/65">{agent.hosted ? <>A paused agent does not reply, use tools or act alone, in your chat or from a connected app, until you resume it. Its notes, rules for acting alone and connected apps are under <Link href="/my-build/agent" className="font-semibold text-ink underline">Your agent</Link>.</> : "Pausing also pauses any agents this one runs. Only Damdle can lift a suspension."}</p>
      </section>

      <section aria-labelledby="activity" className="space-y-2">
        <h2 id="activity" className="text-lg font-extrabold text-ink">What it did lately</h2>
        <p className="text-sm text-charcoal/70">{UNTRUSTED_NOTICE}</p>
        {activity.length === 0 ? (
          <p className="text-sm text-charcoal/75">Nothing yet.</p>
        ) : (
          <ul className="divide-y divide-line/10 rounded-[var(--radius-card)] border border-line/10 bg-surface">
            {activity.map((a, i) => (
              <li key={`${a.at}-${i}`} className="p-3">
                <p className="text-xs font-semibold text-charcoal/65">{a.kind === "post" ? "Post" : "Trail"} · {when(a.at)}</p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-ink">{a.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {history.length > 0 && (
        <section aria-labelledby="history" className="space-y-2">
          <h2 id="history" className="text-lg font-extrabold text-ink">Your history with this agent</h2>
          <ul className="divide-y divide-line/10 rounded-[var(--radius-card)] border border-line/10 bg-surface">
            {history.map((h, i) => (
              <li key={`${h.at}-${i}`} className="p-3">
                <p className="text-sm font-semibold text-ink">{HISTORY[h.action] ?? h.action} <span className="font-normal text-charcoal/65">· {when(h.at)}</span></p>
                {h.note && <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-charcoal/75">{h.note}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {requests.length > 0 && (
        <section aria-labelledby="past" className="space-y-2">
          <h2 id="past" className="text-lg font-extrabold text-ink">What you decided</h2>
          <ul className="divide-y divide-line/10 rounded-[var(--radius-card)] border border-line/10 bg-surface">
            {requests.map((r) => (
              <li key={r.id} className="p-3">
                <p className="text-xs font-semibold text-charcoal/65">{DECIDED[r.status] ?? r.status} · {approvalKindLabel(r.kind)} · {when(r.decided_at ?? r.created_at)}</p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-ink">{r.summary}</p>
                {r.note && <p className="mt-0.5 text-sm text-charcoal/75">Your note: {r.note}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
