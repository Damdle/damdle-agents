import { ReviewAgent } from "@/components/agents/review-agent";
import { SCOPES, onlyScopes } from "@/lib/agents/scopes";
import { AGENT_COLUMNS, type Agent } from "@/lib/agents/types";
import { looksLikeInjection } from "@/lib/agents/untrusted";
import { createClient } from "@/lib/supabase/server";

const WORDS: Record<string, string> = { in_review: "Waiting for review", published: "Listed", suspended: "Suspended" };

export async function AgentsTab() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("agents")
    .select(AGENT_COLUMNS)
    .eq("kind", "third_party")
    .in("status", ["in_review", "suspended", "published"])
    .order("status", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(50)
    .returns<Agent[]>();
  const agents = data ?? [];
  const { data: specs } = agents.length ? await supabase.from("agent_specs").select("agent_id, instructions").in("agent_id", agents.map((a) => a.id)) : { data: [] };
  const spec = new Map((specs ?? []).map((s) => [s.agent_id as string, s.instructions as string]));
  if (!agents.length) return <p className="rounded-[var(--radius-card)] border border-dashed border-line/20 bg-surface p-8 text-center text-sm text-charcoal/70">No community agents yet.</p>;
  return (
    <ul className="space-y-4">
      {agents.map((a) => {
        const text = spec.get(a.id) ?? "";
        return (
          <li key={a.id} className="rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 sm:p-5">
            <p className="font-bold text-ink">{a.name} <span className="text-sm font-normal text-charcoal/65">· {WORDS[a.status]} · version {a.version}</span></p>
            <p className="mt-1 text-sm text-charcoal/80">{a.tagline}</p>
            <p className="mt-2 text-xs font-semibold text-charcoal/70">Asks to: {onlyScopes(a.scopes).map((s) => SCOPES[s].label).join(", ") || "nothing"}</p>
            {looksLikeInjection(text) && <p role="alert" className="mt-2 rounded-lg bg-warning-bg px-3 py-2 text-xs text-warning">The instructions contain wording that tries to override rules. Read them closely.</p>}
            <details className="mt-2">
              <summary className="cursor-pointer text-sm font-semibold text-ink">Instructions</summary>
              <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-soft p-3 text-xs text-charcoal/85">{text}</pre>
            </details>
            <ReviewAgent agentId={a.id} status={a.status} />
          </li>
        );
      })}
    </ul>
  );
}
