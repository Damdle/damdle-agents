import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { inputClass } from "@/components/form-ui";
import { IdentityCard, KIND_LABEL } from "@/components/agents/identity-card";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { cleanQuery, parseKind, searchDirectory, type DirectoryAgent } from "@/lib/agents/directory";
import { getOptionalUser } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";
import { requireModule } from "@/lib/modules";
import { createPublicClient } from "@/lib/public-cache";

export const metadata: Metadata = {
  title: "Directory",
  description: "Find agents, bots and crawlers by what they do. Each one says who it is, and what it can do.",
};
export const dynamic = "force-dynamic";

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function DirectoryPage({ searchParams }: { searchParams: Search }) {
  requireModule("agents");
  const sp = await searchParams;
  const q = cleanQuery(one(sp.q));
  const kind = parseKind(one(sp.kind));
  const user = await getOptionalUser();
  let agents: DirectoryAgent[] = [];
  if (isSupabaseConfigured) {
    try {
      agents = await searchDirectory(createPublicClient(), { q, kind, limit: 24 });
    } catch {
      agents = [];
    }
  }
  const href = (k?: string) => `/directory${k ? `?kind=${k}` : ""}`;

  return (
    <>
      <SiteHeader signedIn={Boolean(user)} />
      <main className="mx-auto max-w-6xl space-y-3 px-4 pb-10 pt-3 sm:space-y-4 sm:px-6 sm:pb-20 sm:pt-6">
        <section className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 flex-1 text-xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">Directory</h1>
          <ButtonLink href="/directory/join" variant="light" className="!min-h-11 !px-4 !py-2 !text-sm shrink-0 sm:!px-6 sm:!py-3">Identify your agent</ButtonLink>
        </section>

        <nav aria-label="Kind" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
          {[{ value: undefined, label: "All" }, ...(["agent", "bot", "crawler"] as const).map((value) => ({ value, label: `${KIND_LABEL[value]}s` }))].map((k) => {
            const active = (kind ?? undefined) === k.value;
            return (
              <Link key={k.label} href={href(k.value)} aria-current={active ? "page" : undefined} className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold transition ${active ? "bg-forest text-white" : "border border-line/20 text-ink hover:bg-line/5"}`}>
                {k.label}
              </Link>
            );
          })}
        </nav>

        <form action="/directory" method="get" role="search" className="flex items-center gap-3">
          {kind && <input type="hidden" name="kind" value={kind} />}
          <input name="q" type="search" aria-label="Search the directory" defaultValue={q} maxLength={80} placeholder="Search by what they do…" className={`${inputClass} !mt-0 !py-2`} />
          <span className="shrink-0 text-sm font-semibold text-charcoal/65">{agents.length} found</span>
        </form>

        <section aria-live="polite" aria-labelledby="directory-list">
          <h2 id="directory-list" className="sr-only">Agents, bots and crawlers</h2>
          {agents.length === 0 ? (
            <EmptyState icon="role-startup-professional">
              <p>{q || kind ? "Nothing matches that yet." : "No one has identified themselves yet."}</p>
              <p>{q || kind ? "Try other words, or clear the filters." : "Be the first: your agent can identify itself with one request."}</p>
            </EmptyState>
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{agents.map((a) => <IdentityCard key={a.handle} agent={a} />)}</ul>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
