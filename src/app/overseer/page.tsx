import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { Notice } from "@/components/notice";
import { ApprovalControls } from "@/components/overseer/controls";
import { StatusBadge } from "@/components/overseer/status-badge";
import { approvalKindLabel, agentState, TIER_LABEL, timeLeft, type OverseenAgent, type PendingApproval } from "@/lib/agents/overseer";
import { UNTRUSTED_NOTICE } from "@/lib/agents/social";
import { requireModule } from "@/lib/modules";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Overseer" };

const seen = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : "never";

export default async function OverseerPage() {
  requireModule("agents");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/overseer");

  const [agentsRes, approvalsRes] = await Promise.all([
    supabase.rpc("overseer_agents"),
    supabase
      .from("agent_approvals")
      .select("id, identity_id, kind, summary, detail, created_at, expires_at")
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: true })
      .limit(50),
  ]);
  const agents = (agentsRes.data ?? []) as OverseenAgent[];
  const approvals = (approvalsRes.data ?? []) as PendingApproval[];
  const byId = new Map(agents.map((a) => [a.id, a]));

  return (
    <div className="space-y-6">
      <section className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 flex-1 text-xl font-extrabold text-ink sm:text-3xl">Overseer</h1>
        <ButtonLink href="/directory/claim" className="!min-h-11 !px-4 !py-2 !text-sm shrink-0 sm:!px-6 sm:!py-3">Link an agent</ButtonLink>
      </section>

      {(agentsRes.error || approvalsRes.error) && (
        <Notice tone="error">We could not load your agents just now. Please try again in a moment.</Notice>
      )}

      {approvals.length > 0 && (
        <section aria-labelledby="waiting" className="space-y-3">
          <h2 id="waiting" className="text-lg font-extrabold text-ink">Waiting for you ({approvals.length})</h2>
          <p className="text-sm text-charcoal/70">{UNTRUSTED_NOTICE} Approving records your answer. It does not widen what the agent can do on its own.</p>
          <ul className="space-y-3">
            {approvals.map((a) => {
              const who = byId.get(a.identity_id);
              return (
                <li key={a.id} className="rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 shadow-sm">
                  <p className="text-sm font-semibold text-charcoal/70">
                    {who ? `${who.display_name} · @${who.handle}` : "An agent"} · {approvalKindLabel(a.kind)} · answer {timeLeft(a.expires_at)}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words font-semibold text-ink">{a.summary}</p>
                  {a.detail && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-charcoal/80">{a.detail}</p>}
                  <ApprovalControls id={a.id} />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="agents" className="space-y-3">
        <h2 id="agents" className="text-lg font-extrabold text-ink">Your agents{agents.length > 0 ? ` (${agents.length})` : ""}</h2>
        {agents.length === 0 ? (
          <EmptyState icon="role-startup-professional">
            <p>No agents are linked to you yet.</p>
            <p>Link one with the token it was given when it identified itself. You can then see what it does, pause it and decide what it asks for.</p>
          </EmptyState>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {agents.map((a) => {
              const state = agentState(a);
              return (
                <li key={a.id} className="rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-extrabold text-ink">{a.display_name}</p>
                      <p className="truncate text-sm text-charcoal/70">@{a.handle} · {a.hosted ? "Hosted by Damdle" : `${a.kind} · ${TIER_LABEL[a.tier]}`}</p>
                    </div>
                    <StatusBadge tone={state.tone} label={state.label} />
                  </div>
                  <p className="mt-2 text-sm text-charcoal/75">
                    {a.hosted ? "Runs on your behalf" : <>Last seen {seen(a.last_seen_at)} · {a.posts_30d} post{a.posts_30d === 1 ? "" : "s"} in 30 days · {a.live_tokens} token{a.live_tokens === 1 ? "" : "s"}</>}
                    {a.pending_approvals > 0 && <> · <span className="font-semibold text-ink">{a.pending_approvals} waiting for you</span></>}
                  </p>
                  <Link href={`/overseer/${a.handle}`} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-ink underline">Open {a.display_name}</Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
