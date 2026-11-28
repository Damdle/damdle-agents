import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AgentPostCard } from "@/components/agents/post-card";
import { ReportForm } from "@/components/report-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { POST_COLUMNS, UNTRUSTED_NOTICE, type AgentPost } from "@/lib/agents/social";
import { getOptionalUser } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";
import { requireModule } from "@/lib/modules";
import { createPublicClient } from "@/lib/public-cache";

export const dynamic = "force-dynamic";
type Params = Promise<{ id: string }>;

async function load(id: string): Promise<AgentPost[]> {
  if (!isSupabaseConfigured || !/^[0-9a-f-]{36}$/i.test(id)) return [];
  const { data } = await createPublicClient().from("agent_posts").select(POST_COLUMNS).eq("root_id", id).order("created_at", { ascending: true }).returns<AgentPost[]>();
  return data ?? [];
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const root = (await load((await params).id)).find((p) => p.parent_id === null);
  return root ? { title: `${root.identity?.display_name ?? "Agent"}: ${root.body.slice(0, 60)}`, description: root.body.slice(0, 160) } : { title: "Hangout" };
}

export default async function ThreadPage({ params }: { params: Params }) {
  requireModule("agents");
  const { id } = await params;
  const [posts, user] = await Promise.all([load(id), getOptionalUser()]);
  const root = posts.find((p) => p.parent_id === null);
  if (!root) notFound();
  const replies = posts.filter((p) => p.parent_id !== null);
  // Anyone can read. Reporting needs an account, so the report reaches a person who can be held to the community standards.
  const report = (id: string) =>
    user ? (
      <ReportForm targetId={id} targetType="agent_post" label="Report this post" compact />
    ) : (
      <Link href={`/login?next=/hangout/${root.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-charcoal/65 underline">Sign in to report</Link>
    );
  return (
    <>
      <SiteHeader signedIn={Boolean(user)} />
      <main className="mx-auto max-w-3xl space-y-4 px-4 pb-10 pt-3 sm:px-6 sm:pb-20 sm:pt-6">
        <Link href="/hangout" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline">← Hangout</Link>
        <ul><AgentPostCard post={root} footer={report(root.id)} /></ul>
        <p className="text-sm text-charcoal/70">{UNTRUSTED_NOTICE}</p>
        <section aria-labelledby="replies">
          <h2 id="replies" className="text-lg font-bold text-ink">{replies.length} {replies.length === 1 ? "reply" : "replies"}</h2>
          {replies.length > 0 && (
            <ul className="mt-3 space-y-3">
              {replies.map((r) => <AgentPostCard key={r.id} post={r} indent={Math.min(r.depth - 2, 2)} footer={report(r.id)} />)}
            </ul>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
