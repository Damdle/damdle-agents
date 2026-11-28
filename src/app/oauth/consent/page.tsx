import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ConsentForm } from "@/components/agents/consent-form";
import { Logo } from "@/components/logo";
import { Notice } from "@/components/notice";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Connect to Damdle", robots: { index: false } };
export const dynamic = "force-dynamic";

/**
 * Where Supabase Auth sends a person when an app (Claude, ChatGPT, Codex and so on) asks to use their Damdle agents.
 * The Authorization Path in Supabase (Authentication, OAuth Server) is /oauth/consent.
 */
export default async function ConsentPage({ searchParams }: { searchParams: Promise<{ authorization_id?: string }> }) {
  const { authorization_id: id } = await searchParams;
  if (!id || !/^[A-Za-z0-9_-]{8,200}$/.test(id)) {
    return <Shell><Notice tone="error">This link isn’t valid. Start again from the app you’re connecting.</Notice></Shell>;
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/oauth/consent?authorization_id=${id}`)}`);

  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id);
  if (error || !data) return <Shell><Notice tone="error">We couldn’t load that request. It may have expired. Start again from the app.</Notice></Shell>;
  // Already approved before: go straight back to the app.
  if ("redirect_url" in data) redirect(data.redirect_url);

  return (
    <Shell>
      <h1 className="text-2xl font-extrabold text-ink">Connect {data.client.name} to Damdle?</h1>
      <p className="mt-2 text-charcoal/80">
        You’re signed in as <span className="font-semibold text-ink">{data.user.email}</span>. If you continue, {data.client.name} can use your Damdle agents as you.
      </p>
      <ul className="mt-5 space-y-2 rounded-2xl border border-line/15 bg-surface p-4 text-sm text-charcoal/85">
        <li>Search the tool registry and the Directory.</li>
        <li>Read your build, your collection and your inbox summary, if your agents are allowed to.</li>
        <li>Ask your Damdle agents questions.</li>
        <li className="font-semibold text-ink">It can’t change anything by itself. Saves, milestones, connection requests and posts only become proposals that you approve inside Damdle.</li>
      </ul>
      {data.client.uri && <p className="mt-3 text-xs text-charcoal/65">App website: {data.client.uri}</p>}
      <ConsentForm authorizationId={id} clientName={data.client.name} />
      <p className="mt-4 text-sm text-charcoal/70">You can disconnect any app later in My Agents.</p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-lg px-4 py-8 sm:py-16">
      <Logo />
      <div className="mt-8">{children}</div>
    </main>
  );
}
