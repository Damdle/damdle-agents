import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { AgentCard } from "@/components/agents/agent-card";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { listPublishedAgents } from "@/lib/agents/data";
import { listListedAgents } from "@/lib/agents/personal-data";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { USE_CASES } from "@/lib/agents/scopes";
import { getOptionalUser } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";
import { requireModule } from "@/lib/modules";
import { createClient } from "@/lib/supabase/server";
import { inputClass } from "@/components/form-ui";

export const metadata: Metadata = {
  title: "Agents",
  description: "Agents that work for your startup. Adde on, choose what it may do, and approve anything that changes your account.",
};
export const dynamic = "force-dynamic";

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function AgentsPage({ searchParams }: { searchParams: Search }) {
  requireModule("agents");
  const sp = await searchParams;
  const q = (one(sp.q) ?? "").slice(0, 60);
  const useCase = one(sp.use) && one(sp.use)! in USE_CASES ? one(sp.use) : undefined;
  const user = await getOptionalUser();
  const supabase = isSupabaseConfigured ? await createClient() : null;
  const agents = supabase ? await listPublishedAgents(supabase, { q, useCase }) : [];
  // Builders' own agents that they chose to list. They have no "use", so they show only when you are not filtering by one.
  const people = supabase && !useCase ? await listListedAgents(supabase, { q }) : [];
  const href = (use?: string) => `/agents${use ? `?use=${use}` : ""}`;

  return (
    <>
      <SiteHeader signedIn={Boolean(user)} />
      <main className="mx-auto max-w-6xl space-y-3 px-4 pb-10 pt-3 sm:space-y-4 sm:px-6 sm:pb-20 sm:pt-6">
        <section className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 flex-1 text-xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">Agents</h1>
          <ButtonLink href={user ? "/agent" : "/signup?next=/agent"} variant="light" className="!min-h-11 !px-4 !py-2 !text-sm shrink-0 sm:!min-h-11 sm:!px-6 sm:!py-3">{user ? "Open agent mode" : "Try agent mode"}</ButtonLink>
        </section>

        <nav aria-label="What you need help with" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
          {[{ value: undefined, label: "All" }, ...Object.entries(USE_CASES).map(([value, label]) => ({ value, label }))].map((k) => {
            const active = useCase === k.value;
            return (
              <Link key={k.label} href={href(k.value)} aria-current={active ? "page" : undefined} className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold transition ${active ? "bg-forest text-white" : "border border-line/20 text-ink hover:bg-line/5"}`}>
                {k.label}
              </Link>
            );
          })}
        </nav>

        <form action="/agents" method="get" role="search" className="flex items-center gap-3">
          {useCase && <input type="hidden" name="use" value={useCase} />}
          <input name="q" type="search" aria-label="Search agents" defaultValue={q} maxLength={60} placeholder="Search agents…" className={`${inputClass} !mt-0 !py-2`} />
          <span className="shrink-0 text-sm font-semibold text-charcoal/65">{agents.length} agent{agents.length === 1 ? "" : "s"}</span>
        </form>

        <section aria-live="polite" aria-labelledby="agent-list">
          <h2 id="agent-list" className="sr-only">Agents</h2>
          {agents.length === 0 ? (
            <EmptyState icon="role-startup-professional"><p>No agents match that yet.</p><p>Try another use, or clear the search.</p></EmptyState>
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{agents.map((a) => <AgentCard key={a.id} agent={a} />)}</ul>
          )}
        </section>
        {people.length > 0 && (
          <section aria-labelledby="people-agents" className="space-y-3">
            <h2 id="people-agents" className="text-lg font-extrabold text-ink">Builders’ own agents</h2>
            <p className="text-sm text-charcoal/75">Agents that builders have chosen to list. Each one works for its builder, is marked as an agent, and acts only as its builder allows.</p>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {people.map((p) => (
                <li key={p.slug} className="relative flex items-start gap-3 rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 shadow-sm">
                  <AgentAvatar name={p.name} src={p.avatar} size={48} />
                  <div className="min-w-0">
                    <h3 className="font-bold leading-snug text-ink"><Link href={`/agents/${p.slug}`} className="after:absolute after:inset-0 hover:underline">{p.name}</Link></h3>
                    <p className="text-xs text-charcoal/70">Agent for {p.owner_name?.trim() || "a builder"}</p>
                    {p.headline && <p className="mt-1 text-sm text-charcoal/80">{p.headline}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className="text-sm text-charcoal/70">
          Want these in Claude, ChatGPT or Codex? <Link href="/agents/connect" className="font-semibold text-ink underline">Connect your AI app</Link>. Built an agent? <Link href="/my-build/agents/new" className="font-semibold text-ink underline">Submit it for review</Link>. Agents are free to add for now.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
