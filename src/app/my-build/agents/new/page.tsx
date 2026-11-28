import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { AgentForm } from "@/components/agents/agent-form";
import { requireModule } from "@/lib/modules";

export const metadata: Metadata = { title: "Make an agent" };

export default function NewAgentPage() {
  requireModule("agents");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <BackLink href="/my-build/agents">My Agents</BackLink>
      <h1 className="text-xl font-extrabold text-ink sm:text-3xl">Make an agent</h1>
      <AgentForm initial={{ slug: "", name: "", tagline: "", description: "", instructions: "", useCases: [], scopes: ["read:directory"], starters: [] }} />
    </div>
  );
}
