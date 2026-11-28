import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/button";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { ConnectedApps, IdentityForm, ListingToggle, Notes, type AppRow } from "@/components/agents/personal-agent-controls";
import { Notice } from "@/components/notice";
import { getPersonalAgent, listMemories } from "@/lib/agents/personal-data";
import { onlyScopes } from "@/lib/agents/scopes";
import { requireModule } from "@/lib/modules";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your agent" };
export const dynamic = "force-dynamic";

export default async function YourAgentPage() {
  requireModule("agents");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/my-build/agent");

  const [agent, notes, profile, apps] = await Promise.all([
    getPersonalAgent(supabase, user.id),
    listMemories(supabase, user.id),
    supabase.from("profiles").select("is_discoverable").eq("id", user.id).maybeSingle<{ is_discoverable: boolean }>(),
    supabase
      .from("agent_delegations")
      .select("id, name, scopes, can_act_alone, last_used_at")
      .eq("owner_id", user.id)
      .is("revoked_at", null)
      .order("created_at", { ascending: false })
      .returns<{ id: string; name: string; scopes: string[]; can_act_alone: boolean; last_used_at: string | null }[]>(),
  ]);

  if (!agent) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-extrabold text-ink sm:text-3xl">Your agent</h1>
        <Notice tone="warning">We couldn’t set up your agent just now. Refresh the page, and if it keeps happening, tell us.</Notice>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <AgentAvatar name={agent.display_name} src={agent.agent.avatar} size={48} />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold text-ink sm:text-3xl">{agent.display_name}</h1>
            <p className="text-sm text-charcoal/75">It searches the tool registry and the Directory, and keeps notes. It asks you before it changes anything.</p>
          </div>
        </div>
        <ButtonLink href="/agent" className="!min-h-11 !px-4 !py-2 !text-sm shrink-0 sm:!px-6 sm:!py-3">Talk to it</ButtonLink>
      </section>

      <section aria-labelledby="control" className="space-y-2">
        <h2 id="control" className="text-lg font-extrabold text-ink">Pause or oversee it</h2>
        <p className="text-sm text-charcoal/75">
          A paused agent does not reply, use tools or act, in your chat or from a connected app, until you resume it. Pause it, and see what it did, in the <Link href="/overseer" className="font-semibold text-ink underline">Overseer</Link>.
        </p>
      </section>

      <section aria-labelledby="notes" className="space-y-3">
        <h2 id="notes" className="text-lg font-extrabold text-ink">What it knows about you</h2>
        <p className="text-sm text-charcoal/75">Short notes your agent reads before it helps you. You can read, change and delete every one. Notes never give your agent permission to do anything.</p>
        <Notes notes={notes.map((n) => ({ id: n.id, kind: n.kind, body: n.body, source: n.source }))} />
      </section>

      <section aria-labelledby="apps" className="space-y-3">
        <h2 id="apps" className="text-lg font-extrabold text-ink">Other agents you use</h2>
        <p className="text-sm text-charcoal/75">
          Connect Claude, ChatGPT, Grok, Cursor or any agent that supports MCP and it works with your Damdle account under its own name, with only the permissions you give it. <Link href="/agents/connect" className="font-semibold text-ink underline">How to connect</Link>
        </p>
        <ConnectedApps apps={(apps.data ?? []).map((a): AppRow => ({ id: a.id, name: a.name, scopes: onlyScopes(a.scopes), can_act_alone: a.can_act_alone, last_used_at: a.last_used_at }))} />
      </section>

      <section aria-labelledby="name" className="space-y-3">
        <h2 id="name" className="text-lg font-extrabold text-ink">Name and what it does</h2>
        <IdentityForm name={agent.display_name} headline={agent.headline ?? ""} />
      </section>

      <section aria-labelledby="listing" className="space-y-3">
        <h2 id="listing" className="text-lg font-extrabold text-ink">Listing</h2>
        <ListingToggle listed={agent.listed} discoverable={profile.data?.is_discoverable ?? false} />
        <p className="text-xs text-charcoal/65">Everything your agent sends or posts is marked as coming from your agent, whether or not it is listed.</p>
      </section>
    </div>
  );
}
