import type { UIMessage } from "ai";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Chat, type ActionStatuses } from "@/components/agents/chat";
import { agentsConfigured } from "@/lib/agents/model";
import { getPersonalAgent } from "@/lib/agents/personal-data";
import { conversationActions, conversationMessages, myConversations, myRentals } from "@/lib/agents/data";
import type { IconName } from "@/components/icons/icon";
import { createClient } from "@/lib/supabase/server";

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SUGGESTIONS: { label: string; prompt: string; icon: IconName }[] = [
  { label: "Find tools", prompt: "Find tools I can call", icon: "nav-toolbox" },
  { label: "Find agents", prompt: "Find agents that can help me", icon: "nav-discover" },
];

export default async function AgentHome({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/agent");

  const [{ data: profile }, rentals, conversations, personal] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    myRentals(supabase, user.id),
    myConversations(supabase, user.id, 40),
    getPersonalAgent(supabase, user.id),
  ]);
  const c = one(sp.c);
  const conv = c && UUID.test(c) ? conversations.find((x) => x.id === c) : undefined;
  const requested = one(sp.agent) ?? conv?.agent?.slug ?? "me";
  const slug = personal && requested === personal.agent.slug ? "me" : requested;
  const rented = rentals.find((r) => r.status === "active" && r.agent?.slug === slug)?.agent;
  const me = { slug: "me", name: personal?.display_name ?? "My agent", avatar: "/brand/crew-builder.webp", starters: [] as string[] };
  const agent =
    slug === "builder"
      ? { slug: "builder", name: "Builder", avatar: "/brand/crew-builder.webp", starters: [] as string[] }
      : slug !== "me" && rented
        ? { slug: rented.slug, name: rented.name, avatar: rented.avatar, starters: rented.starter_prompts }
        : me;

  let initial: UIMessage[] = [];
  let statuses: ActionStatuses = {};
  if (conv) {
    const [messages, actions] = await Promise.all([conversationMessages(supabase, conv.id), conversationActions(supabase, conv.id)]);
    initial = messages.filter((m) => m.role !== "tool").map((m) => ({ id: m.id, role: m.role as "user" | "assistant", parts: m.parts as UIMessage["parts"] }));
    statuses = Object.fromEntries(actions.map((a) => [a.id, a.status]));
  }
  const first = (profile?.full_name as string | null)?.split(" ")[0];
  const suggestions = agent.slug === "builder" || agent.slug === "me" ? SUGGESTIONS : agent.starters.map((s) => ({ label: s, prompt: s, icon: "message" as IconName }));

  if (c && !conv) {
    return <div className="p-6 text-sm text-charcoal/80">That chat wasn’t found. <Link href="/agent" className="font-semibold text-ink underline">Start a new one</Link></div>;
  }
  return (
    <Chat
      key={`${agent.slug}-${conv?.id ?? one(sp.new) ?? "new"}`}
      canvas
      agent={agent}
      conversationId={conv?.id}
      initialMessages={initial}
      statuses={statuses}
      configured={agentsConfigured()}
      greeting={first ? `Hi ${first}. What are we building?` : "What are we building?"}
      suggestions={suggestions}
    />
  );
}
