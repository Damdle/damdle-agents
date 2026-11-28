import { BackLink } from "@/components/back-link";
import type { Metadata } from "next";
import { requireModule } from "@/lib/modules";
import { notFound } from "next/navigation";
import { removeOrganisationAdmin } from "../actions";
import { ButtonLink } from "@/components/button";
import { Notice } from "@/components/notice";
import { OrgVerifiedBadge } from "@/components/org-badge";
import { ResourceLogo } from "@/components/resource-logo";
import { hostOf, logoUrlFor } from "@/lib/links";
import { Avatar } from "@/components/avatar";
import { ReportForm } from "@/components/report-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getOptionalUser } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";
import { ORGANISATION_COLUMNS, ORGANISATION_KINDS, type Organisation } from "@/lib/organisations";
import { createClient } from "@/lib/supabase/server";
import { labelFor } from "@/lib/taxonomy";
import { loadNames } from "@/lib/people";
import { Icon } from "@/components/icons/icon";
import { orgIcon } from "@/lib/icon-map";
import { safeHref } from "@/lib/safe-href";

type Params = Promise<{ slug: string }>;
export const dynamic = "force-dynamic";

async function load(slug: string) {
  if (!isSupabaseConfigured || !/^[a-z0-9-]{3,50}$/.test(slug)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("organisations").select(ORGANISATION_COLUMNS).eq("slug", slug).maybeSingle<Organisation>();
  return data;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const org = await load((await params).slug);
  return org ? { title: org.name, description: org.tagline ?? undefined } : { title: "Organisation" };
}

export default async function OrganisationPage({ params, searchParams }: { params: Params; searchParams: Promise<{ saved?: string }> }) {
  requireModule("orgs");
  const { slug } = await params;
  const { saved } = await searchParams;
  const org = await load(slug);
  if (!org) notFound();
  const user = await getOptionalUser();
  const supabase = await createClient();

  const { data: adminRows } = await supabase.from("organisation_admins").select("user_id").eq("organisation_id", org.id);
  const adminIds = (adminRows ?? []).map((a) => a.user_id as string);
  const isAdmin = Boolean(user && adminIds.includes(user.id));

  const admins = user ? await loadNames(supabase, adminIds) : new Map();
  const where = [org.city, org.country].filter(Boolean).join(", ");

  return (
    <>
      <SiteHeader signedIn={Boolean(user)} />
      <main className="mx-auto max-w-5xl space-y-5 sm:space-y-8 px-4 pb-10 pt-3 sm:px-6 sm:pb-20 sm:pt-6">
        <BackLink href="/orgs">Organisations</BackLink>
        {saved && <Notice tone="success">Saved.</Notice>}
        {org.hidden_at && <Notice tone="warning">This organisation is hidden by a moderator. Only its admins can see it.</Notice>}

        <section className="flex flex-wrap items-start justify-between gap-4 rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 sm:p-6">
          <div className="flex items-start gap-4">
            <ResourceLogo title={org.name} logoUrl={logoUrlFor(org.website)} className="!h-16 !w-16" />
            <div>
              <h1 className="flex flex-wrap items-center gap-2 text-3xl font-extrabold tracking-tight text-ink">
                {org.name}
                <OrgVerifiedBadge verified={Boolean(org.verified_at)} />
              </h1>
              <p className="text-sm font-semibold text-charcoal/65">
                <Icon name={orgIcon(org.kind)} className="mr-1 inline h-4 w-4 align-[-3px]" />
                {labelFor(ORGANISATION_KINDS, org.kind)}
                {where ? ` · ${where}` : ""}
              </p>
              {org.tagline && <p className="mt-2 text-lg text-charcoal/85">{org.tagline}</p>}
              {org.website && (
                <a href={safeHref(org.website)} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 inline-block text-sm font-semibold text-ink underline">
                  {hostOf(org.website) || "Website"} <span className="sr-only">(opens in a new tab)</span>
                </a>
              )}
            </div>
          </div>
          {isAdmin && <ButtonLink href={`/orgs/${org.slug}/edit`} variant="light" className="!py-2">Edit</ButtonLink>}
        </section>

        {org.description && (
          <section className="rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 sm:p-6">
            <h2 className="text-lg font-bold text-ink">About</h2>
            <p className="mt-2 whitespace-pre-line leading-relaxed text-charcoal/80">{org.description}</p>
          </section>
        )}

        {user && (
          <section aria-labelledby="org-admins" className="rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 sm:p-6">
            <h2 id="org-admins" className="text-lg font-bold text-ink">Admins</h2>
            <ul className="mt-3 flex flex-wrap gap-4">
              {adminIds.map((id) => (
                <li key={id} className="flex items-center gap-2 text-sm">
                  <Avatar name={admins.get(id)?.full_name ?? null} src={admins.get(id)?.avatar_url} />
                  <span className="font-semibold text-ink">{admins.get(id)?.full_name || "An admin"}</span>
                  {isAdmin && (id === user.id || adminIds.length > 1) && (
                    <form action={removeOrganisationAdmin}>
                      <input type="hidden" name="organisation_id" value={org.id} />
                      <input type="hidden" name="user_id" value={id} />
                      <button type="submit" className="text-xs font-semibold text-charcoal/65 hover:text-error">
                        {id === user.id ? "Step down" : "Remove"}
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {user && !isAdmin && <ReportForm targetId={org.id} targetType="organisation" label="Report this organisation" compact />}
        <p className="text-xs text-charcoal/65">
          Organisation details are shared by its admins.{" "}
          {org.verified_at ? "Damdle verified this organisation is real." : "Damdle hasn't verified this organisation yet."}
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
