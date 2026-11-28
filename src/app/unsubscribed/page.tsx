import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Email preferences" };

export default async function UnsubscribedPage({ searchParams }: { searchParams: Promise<{ error?: string; u?: string; t?: string }> }) {
  const { error, u, t } = await searchParams;
  return (
    <main className="mx-auto max-w-xl px-6 py-24">
      <Logo />
      <h1 className="mt-8 text-2xl font-extrabold text-ink">
        {error ? "That link didn't work" : "Email preferences"}
      </h1>
      <p className="mt-3 text-charcoal/75">
        {error
          ? "The unsubscribe link may be incomplete. You can turn the digest off in your Builder Profile instead."
          : "Confirm to stop Damdle product emails. You can change your preferences again in your Builder Profile."}
      </p>
      {!error && u && t ? (
        <form action="/api/unsubscribe" method="post" className="mt-6">
          <input type="hidden" name="u" value={u} />
          <input type="hidden" name="t" value={t} />
          <button type="submit" className="rounded-xl bg-ink px-5 py-3 font-semibold text-white">Unsubscribe</button>
        </form>
      ) : null}
      <Link href="/my-build/settings" className="mt-6 inline-block font-semibold text-ink underline">
        Account and privacy
      </Link>
    </main>
  );
}
