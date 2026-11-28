import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getOptionalUser } from "@/lib/data";

export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
export const LEGAL_UPDATED = "24 November 2026";

export function Contact() {
  return CONTACT_EMAIL ? (
    <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-ink underline">{CONTACT_EMAIL}</a>
  ) : (
    <span className="font-semibold">the Damdle team</span>
  );
}

/** Shared layout for the standards, privacy and terms pages. */
export async function LegalPage({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  const user = await getOptionalUser();
  return (
    <>
      <SiteHeader signedIn={Boolean(user)} />
      <main className="mx-auto max-w-3xl px-4 pb-10 pt-3 sm:px-6 sm:pb-20 sm:pt-6">
        <p className="text-sm font-boldst text-leaf">Last updated {LEGAL_UPDATED}</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{title}</h1>
        <p className="mt-3 text-lg text-charcoal/80">{lead}</p>
        <div className="mt-10 space-y-5 sm:space-y-8 text-charcoal/85 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-ink [&_li]:mt-1.5 [&_p]:mt-3 [&_p]:leading-relaxed [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6">
          {children}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
