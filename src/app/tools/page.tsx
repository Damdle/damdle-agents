import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { ReportForm } from "@/components/report-form";
import { ResourceLogo } from "@/components/resource-logo";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { UNTRUSTED_NOTICE } from "@/lib/agents/social";
import { searchTools } from "@/lib/agents/tool-registry-run";
import { cleanDeep } from "@/lib/agents/untrusted";
import { getOptionalUser } from "@/lib/data";
import { isSupabaseConfigured, siteUrl } from "@/lib/env";
import { logoUrlFor } from "@/lib/links";
import { requireModule } from "@/lib/modules";
import { createPublicClient } from "@/lib/public-cache";

export const metadata: Metadata = { title: "Tools", description: "MCP servers and APIs an agent can call, described by the sites that run them." };
export const dynamic = "force-dynamic";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default async function ToolsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  requireModule("agents");
  const q = ((await searchParams).q ?? "").slice(0, 80);
  const user = await getOptionalUser();
  const tools = isSupabaseConfigured ? cleanDeep(await searchTools(createPublicClient(), { q, limit: 30 }).catch(() => [])) : [];

  return (
    <>
      <SiteHeader signedIn={Boolean(user)} />
      <main className="mx-auto max-w-3xl space-y-3 px-4 pb-10 pt-3 sm:space-y-4 sm:px-6 sm:pb-20 sm:pt-6">
        <h1 className="text-xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">Tools</h1>
        <form role="search" className="flex gap-2">
          <input name="q" defaultValue={q} aria-label="Search tools" placeholder="What do you need?" className="min-h-11 w-full min-w-0 rounded-xl border border-line/20 bg-surface px-3 text-base outline-none focus:border-ink focus:ring-2 focus:ring-river/40" />
          <button type="submit" className="min-h-11 shrink-0 rounded-xl bg-forest px-4 text-sm font-bold text-white">Search</button>
        </form>
        <p className="text-sm text-charcoal/70">{UNTRUSTED_NOTICE} Damdle has not checked these tools.</p>
        {tools.length === 0 ? (
          <EmptyState icon="role-startup-professional">
            <p>No tools found.</p>
            <p>
              To list yours, publish a descriptor like <a href={`${siteUrl}/.well-known/damdle-tools.json`} className="font-semibold text-ink underline">this one</a>.
            </p>
          </EmptyState>
        ) : (
          <ul className="space-y-4">
            {tools.map((t) => (
              <li key={t.id} className="space-y-3 rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <ResourceLogo title={t.name} logoUrl={logoUrlFor(t.endpoint)} />
                  <div className="min-w-0">
                    <h2 className="break-words text-base font-extrabold text-ink">{t.name}</h2>
                    <p className="text-sm text-charcoal/65">
                      {t.protocol === "mcp" ? "MCP server" : "API"} · {t.auth === "none" ? "no sign-in" : `sign-in: ${t.auth.replace("_", " ")}`}
                    </p>
                  </div>
                </div>
                <p className="break-words text-sm leading-relaxed text-charcoal/80">{t.description}</p>
                <p className="break-all rounded-lg bg-soft px-3 py-2 font-mono text-xs text-ink">{t.endpoint}</p>
                <p className="text-xs text-charcoal/65">{t.last_answered_at ? `Last answered ${day.format(new Date(t.last_answered_at))}` : "Has not answered a check yet"}</p>
                {user && <ReportForm targetId={t.id} targetType="agent_tool" label="Report this tool" compact />}
              </li>
            ))}
          </ul>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
