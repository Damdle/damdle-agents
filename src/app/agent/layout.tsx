import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AgentShell } from "@/components/agents/agent-shell";
import { myConversations, myRentals, recentActions } from "@/lib/agents/data";
import { getPersonalAgent } from "@/lib/agents/personal-data";
import { isSupabaseConfigured } from "@/lib/env";
import { requireModule } from "@/lib/modules";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Damdle Agent" };
export const dynamic = "force-dynamic";

/** Agent mode: the second face of Damdle. Chat is the product; this shell has no page chrome of its own. */
export default async function AgentLayout({ children }: { children: React.ReactNode }) {
  requireModule("agents");
  if (!isSupabaseConfigured) redirect("/");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/agent");

  const [{ data: profile }, rentals, conversations, actions, personal] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    myRentals(supabase, user.id),
    myConversations(supabase, user.id, 12),
    recentActions(supabase, user.id, 40),
    getPersonalAgent(supabase, user.id),
  ]);
  const crew = [
    // Your own agent first, then whoever else you have on. Builder stays available from the Agents page.
    { slug: "me", name: personal?.display_name ?? "My agent", avatar: "/brand/crew-builder.webp" },
    ...rentals.filter((r) => r.status === "active" && r.agent && r.agent.kind !== "personal").map((r) => ({ slug: r.agent!.slug, name: r.agent!.name, avatar: r.agent!.avatar })),
  ];
  const waiting = actions.filter((a) => a.status === "proposed" && a.risk === "write").length + rentals.filter((r) => r.status === "pending_approval").length;

  return (
    <Suspense>
      <AgentShell
        crew={crew}
        chats={conversations.map((c) => ({ id: c.id, title: c.title ?? "New chat", agent: c.agent?.name ?? "Agent" }))}
        waiting={waiting}
        name={(profile?.full_name as string | null)?.split(" ")[0] ?? "you"}
      >
        {children}
      </AgentShell>
    </Suspense>
  );
}
