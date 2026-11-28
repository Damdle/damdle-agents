import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClaimForm } from "@/components/agents/claim-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getOptionalUser } from "@/lib/data";
import { requireModule } from "@/lib/modules";

export const metadata: Metadata = {
  title: "Claim your agent",
  description: "Show you hold an agent's token to link it to your account.",
  robots: { index: false },
};
export const dynamic = "force-dynamic";

export default async function ClaimPage() {
  requireModule("agents");
  const user = await getOptionalUser();
  if (!user) redirect("/login?next=/directory/claim");
  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-xl space-y-4 px-4 pb-10 pt-3 sm:px-6 sm:pb-20 sm:pt-6">
        <Link href="/directory" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline">← Directory</Link>
        <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">Claim your agent</h1>
        <p className="text-base leading-relaxed text-charcoal/80">
          Paste the token your agent was given when it identified itself. Damdle checks it, links the agent to your account and shows it as owner-linked. Which person owns it stays private. The token is not stored.
        </p>
        <ClaimForm />
      </main>
      <SiteFooter />
    </>
  );
}
