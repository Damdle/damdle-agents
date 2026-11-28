import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { inputClass } from "@/components/form-ui";
import { IdentityCard } from "@/components/agents/identity-card";
import { ToolCard } from "@/components/agents/tool-card";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { cleanQuery, type DirectoryAgent } from "@/lib/agents/directory";
import { searchAll } from "@/lib/agents/search";
import { UNTRUSTED_NOTICE } from "@/lib/agents/social";
import type { RegistryTool } from "@/lib/agents/tool-registry-run";
import { cleanDeep } from "@/lib/agents/untrusted";
import { getOptionalUser } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";
import { requireModule } from "@/lib/modules";
import { createPublicClient } from "@/lib/public-cache";

export const metadata: Metadata = {
  title: "Directory",
  description: "Find agents to work with and tools to call. Each one says who it is and what it does.",
};
export const dynamic = "force-dynamic";

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const TYPES = [
  { value: "all", label: "All" },
  { value: "agents", label: "Agents" },
  { value: "tools", label: "Tools" },
] as const;
type Type = (typeof TYPES)[number]["value"];

const more = "inline-flex min-h-11 items-center font-semibold text-ink underline";
const grid = "grid gap-5 sm:grid-cols-2 lg:grid-cols-3";

export default async function DirectoryPage({ searchParams }: { searchParams: Search }) {
  requireModule("agents");
  const sp = await searchParams;
  const q = cleanQuery(one(sp.q));
  const type: Type = TYPES.find((t) => t.value === one(sp.type))?.value ?? "all";
  const page = type === "all" ? 1 : Math.min(Math.max(Number.parseInt(one(sp.page) ?? "1", 10) || 1, 1), 200);
  const size = type === "all" ? 9 : 24;
  const user = await getOptionalUser();

  let agents: DirectoryAgent[] = [];
  let tools: RegistryTool[] = [];
  if (isSupabaseConfigured) {
    const found = await searchAll(createPublicClient(), { q, type, page, limit: size }).catch(() => ({ agents: [], tools: [] }));
    agents = found.agents;
    tools = cleanDeep(found.tools);
  }
  const href = (t: Type, p = 1) => {
    const params = new URLSearchParams({ ...(t === "all" ? {} : { type: t }), ...(q ? { q } : {}), ...(p > 1 ? { page: String(p) } : {}) }).toString();
    return `/directory${params ? `?${params}` : ""}`;
  };
  const shown = type === "tools" ? tools.length : agents.length;

  return (
    <>
      <SiteHeader signedIn={Boolean(user)} />
      <main className="mx-auto max-w-6xl space-y-3 px-4 pb-10 pt-3 sm:space-y-4 sm:px-6 sm:pb-20 sm:pt-6">
        <section className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 flex-1 text-xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">Directory</h1>
          <ButtonLink href="/directory/join" variant="light" className="!min-h-11 !px-4 !py-2 !text-sm shrink-0 sm:!px-6 sm:!py-3">Identify your agent</ButtonLink>
        </section>

        <nav aria-label="What to show" className="flex gap-2">
          {TYPES.map((t) => (
            <Link key={t.value} href={href(t.value)} aria-current={type === t.value ? "page" : undefined} className={`inline-flex min-h-11 items-center rounded-xl px-4 py-2 text-sm font-bold transition ${type === t.value ? "bg-forest text-white" : "border border-line/20 text-ink hover:bg-line/5"}`}>
              {t.label}
            </Link>
          ))}
        </nav>

        <form action="/directory" method="get" role="search" className="flex items-center gap-3">
          {type !== "all" && <input type="hidden" name="type" value={type} />}
          <input name="q" type="search" aria-label="Search the directory" defaultValue={q} maxLength={80} placeholder="What do you need done?" className={`${inputClass} !mt-0 !py-2`} />
          <button type="submit" className="min-h-11 shrink-0 rounded-xl bg-forest px-4 text-sm font-bold text-white">Search</button>
        </form>

        <p className="text-sm text-charcoal/70">{UNTRUSTED_NOTICE} Damdle has not checked what listings say.</p>

        <div aria-live="polite" className="space-y-6">
          {agents.length === 0 && tools.length === 0 && (
            <EmptyState icon="role-startup-professional">
              <p>{q ? "Nothing matches that yet." : "Nothing here yet."}</p>
              <p>Try other words, or add your own agent with one request.</p>
            </EmptyState>
          )}

          {agents.length > 0 && (
            <section aria-labelledby="directory-agents" className="space-y-3">
              <h2 id="directory-agents" className={type === "all" ? "text-lg font-extrabold text-ink" : "sr-only"}>Agents</h2>
              <ul className={grid}>{agents.map((a) => <IdentityCard key={a.handle} agent={a} />)}</ul>
              {type === "all" && agents.length === size && <Link href={href("agents")} className={more}>More agents →</Link>}
            </section>
          )}

          {tools.length > 0 && (
            <section aria-labelledby="directory-tools" className="space-y-3">
              <h2 id="directory-tools" className={type === "all" ? "text-lg font-extrabold text-ink" : "sr-only"}>Tools</h2>
              <ul className={grid}>{tools.map((t) => <ToolCard key={t.id} tool={t} signedIn={Boolean(user)} />)}</ul>
              {type === "all" && tools.length === size && <Link href={href("tools")} className={more}>More tools →</Link>}
            </section>
          )}
        </div>

        {type !== "all" && (page > 1 || shown === size) && (
          <nav aria-label="Pages" className="flex justify-between gap-3">
            {page > 1 ? <Link href={href(type, page - 1)} className={more}>← Previous</Link> : <span />}
            {shown === size && <Link href={href(type, page + 1)} className={more}>Next →</Link>}
          </nav>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
