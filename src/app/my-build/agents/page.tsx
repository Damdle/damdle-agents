import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { AgentCard } from "@/components/agents/agent-card";
import { DisconnectApp, PendingRental, ProposalControls, RentalControls } from "@/components/agents/crew-controls";
import { effectiveScopes, myRentals, recentActions } from "@/lib/agents/data";
import { onlyScopes } from "@/lib/agents/scopes";
import { AGENT_COLUMNS, type Agent } from "@/lib/agents/types";
import { requireModule } from "@/lib/modules";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My Agents" };

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";
const STATUS_WORDS: Record<string, string> = { proposed: "Waiting for you", declined: "Declined", executed: "Done", failed: "Didn’t go through", expired: "Expired" };

export default async function MyCrewPage() {
  requireModule("agents");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  const [rentals, actions, usage, mine, grants] = await Promise.all([
    myRentals(supabase, user.id),
    recentActions(supabase, user.id),
    supabase.from("agent_usage").select("agent_id, input_tokens, output_tokens").eq("user_id", user.id).gte("created_at", since.toISOString()).limit(2000),
    supabase.from("agents").select(AGENT_COLUMNS).eq("creator_id", user.id).order("created_at", { ascending: false }).returns<Agent[]>(),
    supabase.auth.oauth.listGrants().then((r) => r.data ?? []).catch(() => []),
  ]);
  const usedBy = new Map<string, number>();
  for (const u of usage.data ?? []) usedBy.set(u.agent_id as string, (usedBy.get(u.agent_id as string) ?? 0) + (u.input_tokens as number) + (u.output_tokens as number));

  const pendingRentals = rentals.filter((r) => r.status === "pending_approval" && r.agent);
  const onCrew = rentals.filter((r) => r.status !== "pending_approval" && r.agent && r.agent.kind !== "personal");
  const personalRental = rentals.find((r) => r.agent?.kind === "personal");
  const waiting = actions.filter((a) => a.status === "proposed" && a.risk === "write");
  const log = actions.filter((a) => a.risk !== "read" || a.status !== "executed").slice(0, 15);

  return (
    <div className="space-y-8">
      <section className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 flex-1 text-xl font-extrabold text-ink sm:text-3xl">My Agents</h1>
        <ButtonLink href="/agents" className="!min-h-11 !px-4 !py-2 !text-sm shrink-0 sm:!min-h-11 sm:!px-6 sm:!py-3">Add an agent</ButtonLink>
      </section>

      {personalRental?.agent && (
        <section aria-labelledby="mine" className="rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 shadow-sm">
          <h2 id="mine" className="sr-only">Your personal agent</h2>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <AgentAvatar name={personalRental.agent.name} src={personalRental.agent.avatar} size={48} />
              <div className="min-w-0">
                <p className="font-bold text-ink">{personalRental.agent.name} <span className="ml-1 rounded-full bg-lime-wash px-2 py-0.5 text-xs font-bold">Yours</span></p>
                <p className="text-xs text-charcoal/70">Today: {(usedBy.get(personalRental.agent.id) ?? 0).toLocaleString("en-GB")} of {personalRental.daily_token_limit.toLocaleString("en-GB")} tokens</p>
              </div>
            </div>
            <Link href="/my-build/agent" className="text-sm font-semibold text-ink underline">Rules, notes and listing</Link>
          </div>
        </section>
      )}

      {(waiting.length > 0 || pendingRentals.length > 0) && (
        <section aria-labelledby="waiting" className="space-y-3">
          <h2 id="waiting" className="text-lg font-extrabold text-ink">Waiting for you</h2>
          <ul className="space-y-3">
            {pendingRentals.map((r) => (
              <li key={r.id} className="rounded-[var(--radius-card)] border border-line/20 bg-surface p-4">
                <p className="font-bold text-ink">{r.agent!.name} <span className="text-sm font-normal text-charcoal/65">· asked to join from your API token</span></p>
                <PendingRental rentalId={r.id} agentName={r.agent!.name} declared={onlyScopes(r.agent!.scopes)} />
              </li>
            ))}
            {waiting.map((a) => (
              <li key={a.id} className="rounded-[var(--radius-card)] border border-line/20 bg-surface p-4">
                <p className="text-sm font-bold text-charcoal/60">{a.agent?.name ?? "Agent"} proposes</p>
                <p className="mt-1 text-sm text-ink">{a.summary}</p>
                <ProposalControls actionId={a.id} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="crew" className="space-y-3">
        <h2 id="crew" className="text-lg font-extrabold text-ink">Your agents</h2>
        {onCrew.length === 0 ? (
          <EmptyState icon="role-startup-professional"><p>You haven’t added any agents yet.</p><p>Ask the Builder anything from the Ask button, or <Link href="/agents" className="font-semibold text-ink underline">browse the agents</Link>.</p></EmptyState>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {onCrew.map((r) => {
              const a = r.agent!;
              const used = usedBy.get(a.id) ?? 0;
              return (
                <li key={r.id} className="rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 shadow-sm">
                  <div className="flex items-center gap-3">
                    <AgentAvatar name={a.name} src={a.avatar} size={48} />
                    <div className="min-w-0">
                      <p className="font-bold text-ink"><Link href={`/agents/${a.slug}`} className="hover:underline">{a.name}</Link> <span className="ml-1 rounded-full bg-sand px-2 py-0.5 text-xs font-bold">{r.status === "paused" ? "Paused" : "Working"}</span></p>
                      <p className="text-xs text-charcoal/70">Today: {used.toLocaleString("en-GB")} of {r.daily_token_limit.toLocaleString("en-GB")} tokens</p>
                    </div>
                  </div>
                  <progress className="mt-2 h-1.5 w-full accent-[var(--color-chart)]" max={r.daily_token_limit} value={Math.min(used, r.daily_token_limit)} aria-label={`${a.name} daily use`} />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    {r.status === "active" ? <Link href={`/chat?agent=${a.slug}`} className="text-sm font-semibold text-ink underline">Chat with {a.name}</Link> : <span />}
                  </div>
                  <RentalControls rentalId={r.id} status={r.status} declared={onlyScopes(a.scopes)} granted={effectiveScopes(r, a)} limit={r.daily_token_limit} />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="activity" className="space-y-3">
        <h2 id="activity" className="text-lg font-extrabold text-ink">Recent activity</h2>
        {log.length === 0 ? <p className="text-sm text-charcoal/70">Nothing yet. Every request an agent makes shows up here.</p> : (
          <ul className="divide-y divide-line/10 rounded-[var(--radius-card)] border border-line/10 bg-surface">
            {log.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 text-ink"><span className="font-bold">{a.agent?.name ?? "Agent"}</span>{a.delegation?.name ? ` via ${a.delegation.name}` : ""} · {a.summary}</span>
                <span className="shrink-0 text-xs text-charcoal/65">{STATUS_WORDS[a.status] ?? a.status}{a.decided_by === "policy" ? " on your rules" : ""} · {when(a.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="apps" className="space-y-3">
        <h2 id="apps" className="text-lg font-extrabold text-ink">Connected apps</h2>
        <p className="text-sm text-charcoal/75">Use your Damdle agents inside Claude, ChatGPT, Codex and other apps. <Link href="/agents/connect" className="font-semibold text-ink underline">How to connect</Link></p>
        {grants.length > 0 && (
          <ul className="space-y-2">
            {grants.map((g) => (
              <li key={g.client.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/10 bg-surface px-4 py-3 text-sm">
                <span><span className="font-bold text-ink">{g.client.name}</span><span className="block text-xs text-charcoal/65">Connected {when(g.granted_at)}</span></span>
                <DisconnectApp clientId={g.client.id} name={g.client.name} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="own" className="space-y-3">
        <h2 id="own" className="text-lg font-extrabold text-ink">Your own agent</h2>
        <p className="text-sm text-charcoal/75">An agent you run yourself identifies itself with one request at <code>/api/agents/identify</code> and gets a token of its own. You link it with that token, then see it, pause it and approve what it asks for in the <Link href="/overseer" className="font-semibold text-ink underline">Overseer</Link>.</p>
      </section>

      <section aria-labelledby="mine" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="mine" className="text-lg font-extrabold text-ink">Agents you’ve made</h2>
          <ButtonLink href="/my-build/agents/new" variant="light" className="!min-h-11 !px-4 !py-2 !text-sm">Make an agent</ButtonLink>
        </div>
        {(mine.data ?? []).length === 0 ? <p className="text-sm text-charcoal/70">Made something useful for builders? Submit it for review and it can join Agents.</p> : (
          <ul className="grid gap-4 md:grid-cols-2">
            {(mine.data ?? []).map((a) => (
              <AgentCard key={a.id} agent={a} href={`/my-build/agents/${a.id}`} status={{ draft: "Draft", in_review: "In review", published: "Listed", rejected: "Needs changes", suspended: "Paused by Damdle" }[a.status]} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
