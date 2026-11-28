import { BackLink } from "@/components/back-link";
import { InfoTip } from "@/components/info-tip";
import type { Metadata } from "next";
import { requireModule } from "@/lib/modules";
import { OrgForm } from "@/components/org-form";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = { title: "Add your organisation" };
export const dynamic = "force-dynamic";

export default function NewOrganisationPage() {
  requireModule("orgs");
  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-2xl px-4 pb-10 pt-3 sm:px-6 sm:pb-20 sm:pt-6">
        <BackLink href="/orgs">Organisations</BackLink>
        <div className="mt-4 mb-4 flex flex-wrap items-center gap-x-1 sm:mb-0">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink">Add your organisation</h1>
          <InfoTip label="About this form" className="contents sm:hidden">Give builders one place to find what you offer. You&rsquo;ll be its first admin. Damdle may verify organisations; only verified ones show the &ldquo;Verified by Damdle&rdquo; badge.</InfoTip>
        </div>
        <p className="mt-2 mb-8 hidden text-charcoal/75 sm:block">
          Give builders one place to find what you offer. You&rsquo;ll be its first admin,. Damdle may verify organisations; only verified ones show the &ldquo;Verified by Damdle&rdquo; badge.
        </p>
        <OrgForm />
      </main>
    </>
  );
}
