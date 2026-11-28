import type { Metadata } from "next";
import Link from "next/link";
import { moderateOrganisation, resolveReport } from "./actions";
import { ORGANISATION_COLUMNS, ORGANISATION_KINDS, type Organisation } from "@/lib/organisations";
import { labelFor } from "@/lib/taxonomy";
import { Button } from "@/components/button";
import { createClient } from "@/lib/supabase/server";
import { safeHref } from "@/lib/safe-href";
import { AgentsTab } from "./agents-tab";
import { NetworkTab } from "./network-tab";

export const metadata: Metadata = { title: "Moderation" };

const TABS = [
  { key: "reports", label: "Reports" },
  { key: "orgs", label: "Organisations" },
  { key: "agents", label: "Agents" },
  { key: "network", label: "Agent network" },
  { key: "log", label: "Log" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const card = "rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 sm:p-5";
const noteClass =
  "w-full rounded-xl border border-line/20 bg-soft px-3 py-2 text-sm outline-none focus:border-ink focus:ring-2 focus:ring-river/40";
const when = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

const REASONS: Record<string, string> = {
  spam: "Spam or scam",
  fake: "Fake or misleading",
  harassment: "Harassment",
  inappropriate: "Inappropriate content",
  other: "Something else",
};

type Report = {
  id: string;
  reporter_id: string;
  target_type: string;
  target_id: string;
  reason: string;
  details: string | null;
  created_at: string;
};
type LogEntry = { id: string; actor_id: string | null; action: string; target_type: string; target_id: string; note: string | null; created_at: string };

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-[var(--radius-card)] border border-dashed border-line/20 bg-surface p-8 text-center text-sm text-charcoal/70">{children}</p>;
}

function NoteField() {
  return <input name="note" maxLength={500} placeholder="Note for the log (optional)" className={noteClass} />;
}

async function profilesById(ids: string[]) {
  const people = new Map<string, { id: string; full_name: string | null }>();
  if (!ids.length) return people;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name").in("id", [...new Set(ids)]).returns<{ id: string; full_name: string | null }[]>();
  for (const p of data ?? []) people.set(p.id, p);
  return people;
}

export default async function ModerationPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: rawTab } = await searchParams;
  const tab: Tab = TABS.some((t) => t.key === rawTab) ? (rawTab as Tab) : "reports";
  const supabase = await createClient();

  const [
    { count: openReports },
    { count: unverifiedOrgs },
    { count: agentsInReview },
    { count: networkReports },
  ] = await Promise.all([
    supabase.from("reports").select("id", { count: "exact", head: true }).eq("status", "open").not("target_type", "in", "(agent_post,agent_identity)"),
    supabase.from("organisations").select("id", { count: "exact", head: true }).is("verified_at", null).is("hidden_at", null),
    supabase.from("agents").select("id", { count: "exact", head: true }).eq("status", "in_review"),
    supabase.from("reports").select("id", { count: "exact", head: true }).eq("status", "open").in("target_type", ["agent_post", "agent_identity"]),
  ]);
  const counts: Record<Tab, number | null> = {
    orgs: unverifiedOrgs,
    agents: agentsInReview,
    network: networkReports,
    reports: openReports,
    log: null,
  };

  return (
    <div className="space-y-5 sm:space-y-8">
      <section>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Keep Damdle trustworthy.</h1>
        <p className="mt-2 max-w-2xl text-charcoal/75">
          Every action here is recorded in the log. People are not told who reviewed their report or listing.
        </p>
      </section>

      <nav aria-label="Moderation" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/moderation?tab=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-xl px-5 py-2 text-sm font-bold transition ${
              tab === t.key ? "bg-forest text-white" : "border border-line/20 text-ink hover:bg-line/5"
            }`}
          >
            {t.label}
            {counts[t.key] ? <span className="ml-1.5 rounded-full bg-lime px-2 py-0.5 text-xs text-forest-deep">{counts[t.key]}</span> : null}
          </Link>
        ))}
      </nav>

      {tab === "reports" && <ReportsTab />}
      {tab === "log" && <LogTab />}
      {tab === "orgs" && <OrgsTab />}
      {tab === "agents" && <AgentsTab />}
      {tab === "network" && <NetworkTab />}
    </div>
  );
}

async function ReportsTab() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("reports")
    .select("id, reporter_id, target_type, target_id, reason, details, created_at")
    .eq("status", "open")
    .not("target_type", "in", "(agent_post,agent_identity)")
    .order("created_at", { ascending: true })
    .limit(50)
    .returns<Report[]>();
  const reports = data ?? [];
  if (!reports.length) return <Empty>No open reports. Nice and quiet.</Empty>;

  const orgIds = reports.filter((r) => r.target_type === "organisation").map((r) => r.target_id);
  const { data: orgRows } = orgIds.length
    ? await supabase.from("organisations").select(ORGANISATION_COLUMNS).in("id", orgIds).returns<Organisation[]>()
    : { data: [] as Organisation[] };
  const orgs = new Map((orgRows ?? []).map((o) => [o.id, o]));
  const perTarget = reports.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.target_id]: (acc[r.target_id] ?? 0) + 1 }), {});

  return (
    <ul className="space-y-4">
      {reports.map((r) => {
        const org = orgs.get(r.target_id);
        return (
          <li key={r.id} className={`${card} space-y-4`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="text-sm text-charcoal/65">Reported {r.target_type}</p>
              <p className="text-xs text-charcoal/65">{when.format(new Date(r.created_at))}</p>
            </div>
            <p className="rounded-xl border-l-4 border-line/30 bg-surface px-4 py-3 text-sm">
              {org ? (
                <>
                  Organisation: <Link href={`/orgs/${org.slug}`} className="font-semibold text-ink underline">{org.name}</Link>
                  {org.hidden_at && <span className="ml-2 text-xs font-semibold text-error">Already hidden</span>}
                </>
              ) : (
                "This organisation has been deleted."
              )}
            </p>
            <div className="rounded-xl bg-soft px-4 py-3 text-sm">
              <p>
                <span className="font-bold text-ink">{REASONS[r.reason] ?? r.reason}</span>
                {perTarget[r.target_id] > 1 && <span className="ml-2 font-semibold text-error">{perTarget[r.target_id]} open reports on this</span>}
              </p>
              {r.details && <p className="mt-2 whitespace-pre-line text-charcoal/80">{r.details}</p>}
            </div>
            <form action={resolveReport} className="space-y-3">
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="target_type" value={r.target_type} />
              <input type="hidden" name="target_id" value={r.target_id} />
              <NoteField />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" name="decision" value="dismissed" variant="light" className="!py-2">Dismiss</Button>
                <Button type="submit" name="decision" value="actioned" variant="light" className="!py-2">Mark as handled</Button>
                {org && !org.hidden_at && (
                  <Button type="submit" name="decision" value="hide" variant="light" className="!py-2 !text-error">Hide organisation</Button>
                )}
              </div>
            </form>
          </li>
        );
      })}
    </ul>
  );
}

async function LogTab() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("moderation_log")
    .select("id, actor_id, action, target_type, target_id, note, created_at")
    .order("created_at", { ascending: false })
    .limit(100)
    .returns<LogEntry[]>();
  const entries = data ?? [];
  if (!entries.length) return <Empty>No moderation actions yet.</Empty>;
  const people = await profilesById(entries.map((e) => e.actor_id).filter((v): v is string => Boolean(v)));

  return (
    <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line/10 bg-surface">
      <table className="w-full text-left text-sm">
        <thead className="bg-soft text-xs uppercase tracking-wide text-charcoal/65">
          <tr>
            <th scope="col" className="px-4 py-3">When</th>
            <th scope="col" className="px-4 py-3">Moderator</th>
            <th scope="col" className="px-4 py-3">Action</th>
            <th scope="col" className="px-4 py-3">Note</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/10">
          {entries.map((e) => (
            <tr key={e.id}>
              <td className="whitespace-nowrap px-4 py-3 text-charcoal/70">{when.format(new Date(e.created_at))}</td>
              <td className="px-4 py-3">{(e.actor_id && people.get(e.actor_id)?.full_name) || "Unknown"}</td>
              <td className="px-4 py-3 font-semibold text-ink">{e.action}</td>
              <td className="px-4 py-3 text-charcoal/70">{e.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function OrgsTab() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("organisations")
    .select(ORGANISATION_COLUMNS)
    .is("verified_at", null)
    .is("hidden_at", null)
    .order("updated_at", { ascending: false })
    .limit(50)
    .returns<Organisation[]>();
  const orgs = data ?? [];
  if (!orgs.length) return <Empty>Every visible organisation is verified.</Empty>;
  const people = await profilesById(orgs.map((o) => o.created_by).filter((v): v is string => Boolean(v)));
  return (
    <ul className="space-y-4">
      {orgs.map((o) => (
        <li key={o.id} className={`${card} space-y-3`}>
          <div>
            <Link href={`/orgs/${o.slug}`} className="text-lg font-bold text-ink underline">{o.name}</Link>
            <p className="text-sm text-charcoal/65">
              {labelFor(ORGANISATION_KINDS, o.kind)}
              {o.country ? ` · ${o.country}` : ""} · added by {(o.created_by && people.get(o.created_by)?.full_name) || "a builder"}
            </p>
          </div>
          {o.website && (
            <a href={safeHref(o.website)} target="_blank" rel="noopener noreferrer nofollow" className="block break-all text-sm font-semibold text-ink underline">
              {o.website}
            </a>
          )}
          {o.tagline && <p className="text-sm text-charcoal/80">{o.tagline}</p>}
          <p className="text-xs text-charcoal/65">
            Verify only after checking the organisation is real (registration, official website) and that the admin represents it.
          </p>
          <form action={moderateOrganisation} className="space-y-3">
            <input type="hidden" name="id" value={o.id} />
            <NoteField />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" name="action" value="verify" variant="secondary" className="!py-2">Verify</Button>
              <Button type="submit" name="action" value="hide" variant="light" className="!py-2 !text-error">Hide</Button>
            </div>
          </form>
        </li>
      ))}
    </ul>
  );
}
