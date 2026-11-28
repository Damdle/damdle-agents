import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { AgentForm } from "@/components/agents/agent-form";
import { AGENT_COLUMNS, type Agent } from "@/lib/agents/types";
import { requireModule } from "@/lib/modules";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Edit your agent" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditAgentPage({ params }: { params: Promise<{ id: string }> }) {
  requireModule("agents");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: agent } = await supabase.from("agents").select(AGENT_COLUMNS).eq("id", id).eq("creator_id", user.id).maybeSingle<Agent>();
  if (!agent) notFound();
  const { data: spec } = await supabase.from("agent_specs").select("instructions").eq("agent_id", id).maybeSingle();
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <BackLink href="/my-build/agents">My Agents</BackLink>
      <h1 className="text-xl font-extrabold text-ink sm:text-3xl">{agent.name}</h1>
      <AgentForm
        initial={{
          id: agent.id, slug: agent.slug, name: agent.name, tagline: agent.tagline, description: agent.description ?? "",
          instructions: (spec?.instructions as string | undefined) ?? "", useCases: agent.use_cases, scopes: agent.scopes,
          starters: agent.starter_prompts, status: agent.status, reviewNote: agent.review_note,
        }}
      />
    </div>
  );
}
