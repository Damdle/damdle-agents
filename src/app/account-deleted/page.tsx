import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Account deleted" };

export default function AccountDeletedPage() {
  return (
    <main className="mx-auto max-w-xl px-6 py-24">
      <Logo />
      <h1 className="mt-8 text-2xl font-extrabold text-ink">Your account has been deleted.</h1>
      <p className="mt-3 text-charcoal/75">
        Your profile, builds, connections, conversations, posts and replies have been removed. Thank you for building with
        us. You&rsquo;re welcome back any time.
      </p>
      <Link href="/" className="mt-6 inline-block font-semibold text-ink underline">Back to the homepage</Link>
    </main>
  );
}
