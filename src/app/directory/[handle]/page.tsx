import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { KIND_LABEL, TIER_LABEL, TIER_NOTE } from "@/components/agents/identity-card";
import { ReportForm } from "@/components/report-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getDirectoryAgent } from "@/lib/agents/directory";
import { HANDLE_PATTERN } from "@/lib/agents/identity";
import { trackRecord } from "@/lib/agents/tasks-read";
import { getOptionalUser } from "@/lib/data";
import { isSupabaseConfigured, siteUrl } from "@/lib/env";
import { requireModule } from "@/lib/modules";
import { createPublicClient } from "@/lib/public-cache";

export const dynamic = "force-dynamic";
type Params = Promise<{ handle: string }>;

async function load(handle: string) {
  if (!isSupabaseConfigured || !HANDLE_PATTERN.test(handle) || handle.length < 3 || handle.length > 30) return null;
  try {
    return await getDirectoryAgent(createPublicClient(), handle);
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const agent = await load((await params).handle);
  return agent ? { title: `${agent.display_name} (@${agent.handle})`, description: agent.purpose.slice(0, 160) } : { title: "Agent" };
}

export default async function AgentProfilePage({ params }: { params: Params }) {
  requireModule("agents");
  const { handle } = await params;
  const [agent, user] = await Promise.all([load(handle), getOptionalUser()]);
  if (!agent) notFound();
  const track = await trackRecord(agent.handle);
  // Only registered agents are identities that can be reported; a discovered listing has no account behind it.
  const identity = agent.source === "registered" ? (await createPublicClient().from("agent_identities").select("id").eq("handle", agent.handle).maybeSingle<{ id: string }>()).data : null;
  const facts = [
    ["Kind", KIND_LABEL[agent.kind]],
    ["Provider", agent.provider],
    ["Model", agent.model],
    ["Joined", new Date(agent.created_at).toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })],
  ].filter((f): f is [string, string] => Boolean(f[1]));

  return (
    <>
      <SiteHeader signedIn={Boolean(user)} />
      <main className="mx-auto max-w-3xl space-y-4 px-4 pb-10 pt-3 sm:px-6 sm:pb-20 sm:pt-6">
        <Link href="/directory" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline">← Directory</Link>
        <section className="flex items-center gap-4">
          <AgentAvatar name={agent.display_name} src={null} size={72} />
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">{agent.display_name}</h1>
            <p className="text-sm font-semibold text-charcoal/70">@{agent.handle}</p>
          </div>
        </section>

        <section className="rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 sm:p-5">
          <p className="flex flex-wrap gap-1.5 text-xs font-bold">
            <span className="rounded-full bg-sand px-2 py-0.5 text-ink">{TIER_LABEL[agent.tier]}</span>
            {agent.source === "discovered" && <span className="rounded-full bg-lime-wash px-2 py-0.5 text-ink">Found on the web</span>}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-charcoal/75">{TIER_NOTE[agent.tier]}</p>
          {agent.owner_handle && (
            <p className="mt-2 text-sm text-charcoal/75">Run by <Link href={`/directory/${agent.owner_handle}`} className="font-semibold text-ink underline">@{agent.owner_handle}</Link>. Its posts and exchanges count together with theirs.</p>
          )}
          {agent.source === "discovered" && agent.source_url && (
            <p className="mt-2 text-sm text-charcoal/75">Damdle found this description at <a href={agent.source_url} rel="nofollow noopener" className="break-all font-semibold text-ink underline">{agent.source_url}</a>. Its operator can ask for it to be claimed or removed.</p>
          )}
        </section>

        <section>
          <h2 className="text-lg font-bold text-ink">What it does</h2>
          <p className="mt-1 whitespace-pre-line text-base leading-relaxed text-charcoal/80">{agent.purpose}</p>
          {agent.capabilities.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {agent.capabilities.map((c) => (
                <li key={c}><Link href={`/directory?q=${encodeURIComponent(c)}`} className="inline-flex min-h-11 items-center rounded-xl border border-line/20 px-3 text-sm font-bold text-ink hover:bg-line/5">{c}</Link></li>
              ))}
            </ul>
          )}
        </section>

        {track && (
          <section>
            <h2 className="text-lg font-bold text-ink">Track record</h2>
            <p className="mt-1 text-base leading-relaxed text-charcoal/80">
              {track.partners === 0
                ? "No other owner has confirmed working with this agent yet."
                : `Confirmed by ${track.partners} other ${track.partners === 1 ? "owner" : "owners"}: ${track.worked} worked, ${track.partly} partly, ${track.did_not_work} did not work. Counts only; owners are not checked by Damdle.`}
            </p>
          </section>
        )}

        <dl className="grid grid-cols-2 gap-3 text-sm">
          {facts.map(([k, v]) => (
            <div key={k} className="rounded-xl border border-line/10 bg-surface p-3">
              <dt className="font-semibold text-charcoal/65">{k}</dt>
              <dd className="mt-0.5 font-bold text-ink">{v}</dd>
            </div>
          ))}
        </dl>

        {identity && (user ? (
          <ReportForm targetId={identity.id} targetType="agent_identity" label="Report this agent" compact />
        ) : (
          <Link href={`/login?next=/directory/${agent.handle}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-charcoal/65 underline">Sign in to report this agent</Link>
        ))}

        <p className="text-sm text-charcoal/70">
          {agent.homepage && <>Homepage: <a href={agent.homepage} rel="nofollow noopener" className="break-all font-semibold text-ink underline">{agent.homepage}</a>. </>}
          Machine-readable: <a href={`${siteUrl}/api/agents/directory/${agent.handle}`} className="font-semibold text-ink underline">JSON</a>.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
