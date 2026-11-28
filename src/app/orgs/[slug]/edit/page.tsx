import type { Metadata } from "next";
import { requireModule } from "@/lib/modules";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { OrgForm } from "@/components/org-form";
import { SiteHeader } from "@/components/site-header";
import { getOptionalUser } from "@/lib/data";
import { ORGANISATION_COLUMNS, type Organisation } from "@/lib/organisations";
import { createClient } from "@/lib/supabase/server";
import { Icon } from "@/components/icons/icon";

export const metadata: Metadata = { title: "Edit organisation" };
export const dynamic = "force-dynamic";

export default async function EditOrganisationPage({ params }: { params: Promise<{ slug: string }> }) {
  requireModule("orgs");
  const { slug } = await params;
  const user = await getOptionalUser();
  if (!user) redirect(`/login?next=/orgs/${slug}/edit`);
  const supabase = await createClient();
  const { data: org } = await supabase.from("organisations").select(ORGANISATION_COLUMNS).eq("slug", slug).maybeSingle<Organisation>();
  if (!org) notFound();
  const { data: admin } = await supabase.rpc("is_organisation_admin", { oid: org.id });
  if (!admin) redirect(`/orgs/${slug}`);
  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-2xl px-4 pb-10 pt-3 sm:px-6 sm:pb-20 sm:pt-6">
        <Link href={`/orgs/${slug}`} className="text-sm font-semibold text-ink underline"><Icon name="back" className="mr-1 inline h-4 w-4 align-[-3px]" />{org.name}</Link>
        <h1 className="mt-4 mb-8 text-3xl font-extrabold tracking-tight text-ink">Edit {org.name}</h1>
        <OrgForm org={org} />
      </main>
    </>
  );
}
