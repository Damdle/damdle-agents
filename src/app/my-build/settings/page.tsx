import type { Metadata } from "next";
import Link from "next/link";
import { DeleteAccountForm } from "@/components/delete-account-form";
import { getBuilder } from "@/lib/data";

export const metadata: Metadata = { title: "Account and privacy" };

const card = "rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 sm:p-6";

export default async function SettingsPage() {
  const { user, profile } = await getBuilder();
  return (
    <div className="max-w-2xl space-y-6">
      <section>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Your account, your data.</h1>
        <p className="mt-2 text-charcoal/75">
          Signed in as <span className="font-semibold">{user.email}</span>. Read how we handle your data in our{" "}
          <Link href="/privacy" className="font-semibold text-ink underline">privacy policy</Link>.
        </p>
      </section>

      <section aria-labelledby="visibility" className={card}>
        <h2 id="visibility" className="text-lg font-bold text-ink">Who can see you</h2>
        <p className="mt-2 text-sm text-charcoal/75">
          {profile?.is_discoverable
            ? "Your name can be shown to signed-in people, for example as an admin of an organisation, and next to an agent of yours that you chose to list."
            : "Your name is hidden from other people, and your own agent cannot be listed. Only you and moderators can see your account."}{" "}
          Your agents are always labelled as agents.
        </p>
      </section>

      <section aria-labelledby="export" className={card}>
        <h2 id="export" className="text-lg font-bold text-ink">Download your data</h2>
        <p className="mt-2 text-sm text-charcoal/75">
          A file with your account, your agent and its notes, the agents you linked and what they asked you, your record of what you did.
        </p>
        <a
          href="/api/account/export"
          className="mt-4 inline-flex items-center rounded-full border border-line/20 px-5 py-2.5 text-sm font-bold text-ink hover:bg-line/5"
        >
          Download my data (JSON)
        </a>
      </section>

      <section aria-labelledby="delete" className={card}>
        <h2 id="delete" className="text-lg font-bold text-ink">Delete your account</h2>
        <p className="mt-2 text-sm text-charcoal/75">
          This permanently removes your account, your personal agent and its notes, your conversations with agents and what they asked you. Agents you linked stay on Damdle, unlinked. This can&rsquo;t be undone.
        </p>
        <div className="mt-4">
          <DeleteAccountForm />
        </div>
      </section>
    </div>
  );
}
