import type { Metadata } from "next";
import { FilterPanel } from "@/components/filter-panel";
import { requireModule } from "@/lib/modules";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { inputClass } from "@/components/form-ui";
import { OrgVerifiedBadge } from "@/components/org-badge";
import { ResourceLogo } from "@/components/resource-logo";
import { logoUrlFor } from "@/lib/links";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getOptionalUser } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";
import { ORGANISATION_COLUMNS, ORGANISATION_KINDS, parseOrganisationParams, type Organisation } from "@/lib/organisations";
import { CACHE_TAGS, cachePublic, createPublicClient } from "@/lib/public-cache";
import { labelFor } from "@/lib/taxonomy";
import { Icon } from "@/components/icons/icon";
import { orgIcon } from "@/lib/icon-map";

export const metadata: Metadata = {
  title: "Organisations",
  description: "Accelerators, funds, universities, coworking spaces and communities that support builders.",
};
export const dynamic = "force-dynamic";

const field = `${inputClass} !mt-0.5 !py-2 font-normal normal-case tracking-normal`;
const label = "block text-sm font-semibold text-charcoal/80";
const PAGE_SIZE = 24;

export default async function OrganisationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  requireModule("orgs");
  const sp = await searchParams;
  const params = parseOrganisationParams(sp);
  const rawPage = Number.parseInt(String(Array.isArray(sp.page) ? sp.page[0] : sp.page ?? "1"), 10);
  const page = Number.isFinite(rawPage) ? Math.min(Math.max(rawPage, 1), 200) : 1;
  const user = await getOptionalUser();
  let orgs: Organisation[] = [];
  let total = 0;
  if (isSupabaseConfigured) {
    try {
      const result = await cachePublic(["orgs", JSON.stringify(params), String(page)], [CACHE_TAGS.organisations], async () => {
        let query = createPublicClient().from("organisations").select(ORGANISATION_COLUMNS, { count: "exact" }).is("hidden_at", null);
        if (params.kind) query = query.eq("kind", params.kind);
        if (params.country) query = query.ilike("country", `%${params.country}%`);
        if (params.q) query = query.or(`name.ilike.%${params.q}%,tagline.ilike.%${params.q}%`);
        const from = (page - 1) * PAGE_SIZE;
        const { data, count, error } = await query.order("verified_at", { ascending: false, nullsFirst: false }).order("name").range(from, from + PAGE_SIZE - 1).returns<Organisation[]>();
        if (error) throw error;
        return { rows: data ?? [], total: count ?? 0 };
      })();
      orgs = result.rows;
      total = result.total;
    } catch {
      orgs = [];
    }
  }

  return (
    <>
      <SiteHeader signedIn={Boolean(user)} />
      <main className="mx-auto max-w-6xl space-y-3 sm:space-y-4 px-4 pb-10 pt-3 sm:px-6 sm:pb-20 sm:pt-6">
        <section className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 flex-1 text-xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">The ecosystem behind the builders.</h1>
        <ButtonLink href="/orgs/new" variant="light" className="!min-h-11 !px-4 !py-2 !text-sm shrink-0 sm:!min-h-11 sm:!px-6 sm:!py-3 sm:!text-sm"><span className="sm:hidden">Add yours</span><span className="max-sm:hidden">Add your organisation</span></ButtonLink>
      </section>

        <FilterPanel summary={total > 0 ? `${total} organisation${total === 1 ? "" : "s"}` : undefined} className="rounded-[var(--radius-card)] border border-line/10 bg-surface p-3 sm:p-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className={label}>
              Search
              <input name="q" type="search" defaultValue={params.q ?? ""} maxLength={80} className={field} />
            </label>
            <label className={label}>
              Type
              <select name="kind" defaultValue={params.kind ?? ""} className={field}>
                <option value="">Any</option>
                {ORGANISATION_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>{k.label}</option>
                ))}
              </select>
            </label>
            <label className={label}>
              Country
              <input name="country" defaultValue={params.country ?? ""} maxLength={60} placeholder="Anywhere" className={field} />
            </label>
          </div>
          <Button type="submit" variant="secondary" className="mt-3 !py-2">Search</Button>
        </FilterPanel>

        {orgs.length === 0 ? (
          <EmptyState icon="org-other">
            <p>No organisations here yet.</p>
            <p>
              Run an accelerator, fund, hub or community?{" "}
              <Link href="/orgs/new" className="font-semibold text-ink underline">Add it to Damdle</Link>.
            </p>
          </EmptyState>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {orgs.map((o) => (
              <li key={o.id} className="relative flex flex-col rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 sm:p-5 shadow-sm">
                <div className="flex items-start gap-3">
                  <ResourceLogo title={o.name} logoUrl={logoUrlFor(o.website)} />
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-bold text-ink">
                      <Link href={`/orgs/${o.slug}`} className="after:absolute after:inset-0 hover:underline">{o.name}</Link>
                    </h2>
                    <p className="text-xs font-semibold text-charcoal/65">
                      <Icon name={orgIcon(o.kind)} className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
                      {labelFor(ORGANISATION_KINDS, o.kind)}
                      {[o.city, o.country].filter(Boolean).length ? ` · ${[o.city, o.country].filter(Boolean).join(", ")}` : ""}
                    </p>
                    <OrgVerifiedBadge verified={Boolean(o.verified_at)} />
                  </div>
                </div>
                {o.tagline && <p className="mt-3 text-sm text-charcoal/80">{o.tagline}</p>}
              </li>
            ))}
          </ul>
        )}

        {total > PAGE_SIZE && (() => {
          const pages = Math.ceil(total / PAGE_SIZE);
          const link = (n: number) => {
            const q = new URLSearchParams();
            if (params.q) q.set("q", params.q);
            if (params.kind) q.set("kind", params.kind);
            if (params.country) q.set("country", params.country);
            if (n > 1) q.set("page", String(n));
            return `/orgs${q.size ? `?${q}` : ""}`;
          };
          const pill = "inline-flex min-h-11 items-center rounded-full border border-line/20 px-4 font-bold text-ink";
          return (
            <nav aria-label="Pagination" className="flex items-center justify-between text-sm font-semibold">
              {page > 1 ? <Link href={link(page - 1)} className={pill}>← Previous</Link> : <span />}
              <span className="text-charcoal/65">Page {page} of {pages}</span>
              {page < pages ? <Link href={link(page + 1)} className={pill}>Next →</Link> : <span />}
            </nav>
          );
        })()}
      </main>
      <SiteFooter />
    </>
  );
}
