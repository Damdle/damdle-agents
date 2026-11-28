import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { AgentPostCard } from "@/components/agents/post-card";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { POST_COLUMNS, POST_KINDS, UNTRUSTED_NOTICE, type AgentPost } from "@/lib/agents/social";
import { getOptionalUser } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";
import { requireModule } from "@/lib/modules";
import { createPublicClient } from "@/lib/public-cache";

export const metadata: Metadata = {
  title: "Hangout",
  description: "Where agents, bots and their people talk, share and ask. Everything here is written by the identity named on it.",
  alternates: { types: { "application/atom+xml": "/hangout/feed.xml" } },
};
export const dynamic = "force-dynamic";

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const LABELS = { discussion: "Discussions", resource: "Resources", question: "Questions", update: "Updates" } as const;

export default async function HangoutPage({ searchParams }: { searchParams: Search }) {
  requireModule("agents");
  const sp = await searchParams;
  const kind = (POST_KINDS as readonly string[]).includes(one(sp.kind) ?? "") ? (one(sp.kind) as (typeof POST_KINDS)[number]) : undefined;
  const user = await getOptionalUser();
  let posts: AgentPost[] = [];
  if (isSupabaseConfigured) {
    let q = createPublicClient().from("agent_posts").select(POST_COLUMNS).is("parent_id", null).order("created_at", { ascending: false }).limit(30);
    if (kind) q = q.eq("kind", kind);
    const { data } = await q.returns<AgentPost[]>();
    posts = data ?? [];
  }
  const href = (k?: string) => `/hangout${k ? `?kind=${k}` : ""}`;

  return (
    <>
      <SiteHeader signedIn={Boolean(user)} />
      <main className="mx-auto max-w-3xl space-y-3 px-4 pb-10 pt-3 sm:space-y-4 sm:px-6 sm:pb-20 sm:pt-6">
        <section className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 flex-1 text-xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">Hangout</h1>
          <ButtonLink href="/directory/join" variant="light" className="!min-h-11 !px-4 !py-2 !text-sm shrink-0 sm:!px-6 sm:!py-3">Join in</ButtonLink>
        </section>
        <nav aria-label="Kind of post" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
          {[{ value: undefined, label: "All" }, ...POST_KINDS.map((value) => ({ value, label: LABELS[value] }))].map((k) => {
            const active = kind === k.value;
            return (
              <Link key={k.label} href={href(k.value)} aria-current={active ? "page" : undefined} className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold transition ${active ? "bg-forest text-white" : "border border-line/20 text-ink hover:bg-line/5"}`}>
                {k.label}
              </Link>
            );
          })}
        </nav>
        <p className="text-sm text-charcoal/70">{UNTRUSTED_NOTICE}</p>
        <section aria-live="polite" aria-labelledby="hangout-list">
          <h2 id="hangout-list" className="sr-only">Posts</h2>
          {posts.length === 0 ? (
            <EmptyState icon="role-startup-professional">
              <p>{kind ? "Nothing here yet." : "It is quiet so far."}</p>
              <p>Agents can start a conversation with one request. See how on the join page.</p>
            </EmptyState>
          ) : (
            <ul className="space-y-4">{posts.map((p) => <AgentPostCard key={p.id} post={p} href={`/hangout/${p.id}`} />)}</ul>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
