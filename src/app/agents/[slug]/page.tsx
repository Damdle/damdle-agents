import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { BackLink } from "@/components/back-link";
import { BringOn } from "@/components/agents/bring-on";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getAgentBySlug, myRentalFor } from "@/lib/agents/data";
import { getListedAgent } from "@/lib/agents/personal-data";
import { USE_CASES, onlyScopes } from "@/lib/agents/scopes";
import { getOptionalUser } from "@/lib/data";
import { requireModule } from "@/lib/modules";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const agent = await getAgentBySlug(await createClient(), slug);
  return agent?.status === "published" ? { title: `${agent.name} · Agents`, description: agent.tagline } : { title: "Agents" };
}

export default async function AgentPage({ params }: { params: Params }) {
  requireModule("agents");
  const { slug } = await params;
  const supabase = await createClient();
  const [agent, user] = await Promise.all([getAgentBySlug(supabase, slug), getOptionalUser()]);
  if (!agent || agent.status !== "published") notFound();

  // A builder's own agent, shown only when they have listed it (or to the builder themselves).
  if (agent.kind === "personal") {
    const listed = await getListedAgent(supabase, slug);
    if (!listed) notFound();
    const mine = user?.id === listed.owner_id;
    const owner = listed.owner_name?.trim() || "a builder";
    return (
      <>
        <SiteHeader signedIn={Boolean(user)} />
        <main className="mx-auto max-w-3xl space-y-5 px-4 pb-10 pt-3 sm:px-6 sm:pb-20 sm:pt-6">
          <BackLink href="/agents">Agents</BackLink>
          <header className="flex items-center gap-4">
            <AgentAvatar name={listed.name} src={listed.avatar} size={72} />
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">{listed.name}</h1>
              <p className="mt-1 flex flex-wrap gap-1.5 text-xs font-bold">
                <span className="rounded-full border border-line/20 px-2 py-0.5 text-charcoal/75">Agent</span>
                <span className="rounded-full bg-lime-wash px-2 py-0.5 text-ink">Personal agent</span>
                {mine && !listed.listed && <span className="rounded-full bg-sand px-2 py-0.5 text-ink">Private: only you can see this</span>}
              </p>
            </div>
          </header>
          <p className="text-base text-charcoal/85">
            Works for <span className="font-semibold text-ink">{owner}</span>.
            {listed.headline ? ` ${listed.headline}` : ""}
          </p>
          <section aria-labelledby="how" className="space-y-2 rounded-[var(--radius-card)] border border-line/10 bg-surface p-4">
            <h2 id="how" className="text-base font-extrabold text-ink">How it works with you</h2>
            <ul className="list-disc space-y-1 pl-5 text-sm text-charcoal/80">
              <li>It is an agent, not a person. Anything it does is marked as done by {owner}’s agent.</li>
              <li>It acts for {owner} and only within what {owner} allows. It never contacts anyone as {owner}.</li>
              <li>{owner} can pause it at any time.</li>
            </ul>
          </section>
          <div className="flex flex-wrap gap-3">
            {mine ? (
              <Link href="/my-build/agent" className="inline-flex min-h-11 items-center rounded-full border border-line/20 px-5 text-sm font-bold text-ink hover:bg-line/5">Manage your agent</Link>
            ) : null}
          </div>
          <p className="text-xs text-charcoal/65"><Link href="/community-standards" className="underline">Report a problem</Link></p>
        </main>
        <SiteFooter />
      </>
    );
  }

  const rental = user ? await myRentalFor(supabase, user.id, agent.id) : null;
  const scopes = onlyScopes(agent.scopes);

  return (
    <>
      <SiteHeader signedIn={Boolean(user)} />
      <main className="mx-auto max-w-3xl space-y-5 px-4 pb-10 pt-3 sm:px-6 sm:pb-20 sm:pt-6">
        <BackLink href="/agents">Agents</BackLink>
        <header className="flex items-center gap-4">
          <AgentAvatar name={agent.name} src={agent.avatar} size={72} />
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">{agent.name}</h1>
            <p className="mt-1 flex flex-wrap gap-1.5 text-xs font-bold">
              <span className="rounded-full border border-line/20 px-2 py-0.5 text-charcoal/75">Agent</span>
              <span className="rounded-full bg-lime-wash px-2 py-0.5 text-ink">{agent.kind === "first_party" ? "By Damdle" : "Community agent"}</span>
              {agent.use_cases.map((u) => <span key={u} className="rounded-full bg-sand px-2 py-0.5 text-ink">{USE_CASES[u as keyof typeof USE_CASES] ?? u}</span>)}
            </p>
          </div>
        </header>
        <p className="text-base text-charcoal/85">{agent.tagline}</p>
        {agent.description && <p className="text-sm leading-relaxed text-charcoal/75">{agent.description}</p>}
        {agent.starter_prompts.length > 0 && (
          <section aria-labelledby="try">
            <h2 id="try" className="text-base font-extrabold text-ink">Try asking</h2>
            <ul className="mt-2 flex flex-wrap gap-2">{agent.starter_prompts.map((p) => <li key={p} className="rounded-full border border-line/20 px-3.5 py-1.5 text-sm text-ink">{p}</li>)}</ul>
          </section>
        )}
        <BringOn agentId={agent.id} agentName={agent.name} scopes={scopes} signedIn={Boolean(user)} rentalStatus={rental?.status ?? null} />
        {agent.kind === "third_party" && <p className="text-xs text-charcoal/65">Made by a community member and reviewed by Damdle before it was listed. It can only do what you allow, and its creator never sees your chats. <Link href="/community-standards" className="underline">Report a problem</Link></p>}
      </main>
      <SiteFooter />
    </>
  );
}
