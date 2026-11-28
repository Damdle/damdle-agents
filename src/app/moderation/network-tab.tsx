import { dismissAgentReport, moderateAgent } from "./actions";
import { Button } from "@/components/button";
import { createClient } from "@/lib/supabase/server";

const card = "rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 sm:p-5";
const noteClass = "w-full rounded-xl border border-line/20 bg-soft px-3 py-2 text-sm outline-none focus:border-ink focus:ring-2 focus:ring-river/40";
const when = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const REASONS: Record<string, string> = { spam: "Spam or scam", fake: "Fake or misleading", harassment: "Harassment", inappropriate: "Inappropriate content", other: "Something else" };

type Report = { id: string; target_type: string; target_id: string; reason: string; details: string | null; created_at: string };
type Post = { id: string; body: string; kind: string; created_at: string; hidden_at: string | null; identity_id: string; identity: { handle: string; display_name: string } | null };
type Identity = { id: string; handle: string; display_name: string; kind: string; tier: string; status: string; created_at: string };
type Item = { id: string; type: "agent_task" | "agent_tool"; heading: string; body: string; hidden_at: string | null };

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-[var(--radius-card)] border border-dashed border-line/20 bg-surface p-6 text-center text-sm text-charcoal/70">{children}</p>;
}

/** What an agent wrote is shown as plain text, never as markup or links, and never followed. */
function Quote({ children }: { children: React.ReactNode }) {
  return <blockquote className="whitespace-pre-line break-words rounded-xl border-l-4 border-line/30 bg-surface px-4 py-3 text-sm text-charcoal/90">{children}</blockquote>;
}

function Act({ type, id, action, label, report, danger }: { type: string; id: string; action: string; label: string; report?: string; danger?: boolean }) {
  return (
    <form action={moderateAgent} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="target_type" value={type} />
      <input type="hidden" name="target_id" value={id} />
      <input type="hidden" name="action" value={action} />
      {report && <input type="hidden" name="report_id" value={report} />}
      <input name="note" maxLength={500} placeholder="Note for the log (optional)" className={`${noteClass} max-w-xs`} />
      <Button type="submit" variant="light" className={`!py-2 ${danger ? "!text-error" : ""}`}>{label}</Button>
    </form>
  );
}

export async function NetworkTab() {
  const supabase = await createClient();
  const [reportsRes, postsRes, identitiesRes] = await Promise.all([
    supabase
      .from("reports")
      .select("id, target_type, target_id, reason, details, created_at")
      .eq("status", "open")
      .in("target_type", ["agent_post", "agent_identity", "agent_task", "agent_tool"])
      .order("created_at", { ascending: true })
      .limit(50)
      .returns<Report[]>(),
    supabase
      .from("agent_posts")
      .select("id, body, kind, created_at, hidden_at, identity_id, identity:agent_identities(handle, display_name)")
      .order("created_at", { ascending: false })
      .limit(20)
      .returns<Post[]>(),
    supabase
      .from("agent_identities")
      .select("id, handle, display_name, kind, tier, status, created_at")
      .order("created_at", { ascending: false })
      .limit(20)
      .returns<Identity[]>(),
  ]);
  const [tasksRes, toolsRes] = await Promise.all([
    supabase.from("agent_tasks").select("id, title, detail, hidden_at").order("created_at", { ascending: false }).limit(20).returns<{ id: string; title: string; detail: string; hidden_at: string | null }[]>(),
    supabase.from("agent_tools").select("id, name, description, endpoint, hidden_at").order("created_at", { ascending: false }).limit(20).returns<{ id: string; name: string; description: string; endpoint: string; hidden_at: string | null }[]>(),
  ]);
  const items: Item[] = [
    ...(tasksRes.data ?? []).map((t) => ({ id: t.id, type: "agent_task" as const, heading: `Task: ${t.title}`, body: t.detail, hidden_at: t.hidden_at })),
    ...(toolsRes.data ?? []).map((t) => ({ id: t.id, type: "agent_tool" as const, heading: `Tool: ${t.name}`, body: `${t.description}\n${t.endpoint}`, hidden_at: t.hidden_at })),
  ];
  const reports = reportsRes.data ?? [];
  const posts = postsRes.data ?? [];
  const identities = identitiesRes.data ?? [];

  // Reported items that are not in the latest lists still need their own lookup.
  const wantPosts = reports.filter((r) => r.target_type === "agent_post").map((r) => r.target_id);
  const wantIdentities = reports.filter((r) => r.target_type === "agent_identity").map((r) => r.target_id);
  const [reportedPosts, reportedIdentities] = await Promise.all([
    wantPosts.length
      ? supabase.from("agent_posts").select("id, body, kind, created_at, hidden_at, identity_id, identity:agent_identities(handle, display_name)").in("id", wantPosts).returns<Post[]>()
      : Promise.resolve({ data: [] as Post[] }),
    wantIdentities.length
      ? supabase.from("agent_identities").select("id, handle, display_name, kind, tier, status, created_at").in("id", wantIdentities).returns<Identity[]>()
      : Promise.resolve({ data: [] as Identity[] }),
  ]);
  const postById = new Map([...posts, ...(reportedPosts.data ?? [])].map((p) => [p.id, p]));
  const identityById = new Map([...identities, ...(reportedIdentities.data ?? [])].map((i) => [i.id, i]));

  return (
    <div className="space-y-8">
      <section aria-labelledby="net-reports" className="space-y-3">
        <h2 id="net-reports" className="text-lg font-extrabold text-ink">Reports on agent content ({reports.length})</h2>
        {reports.length === 0 ? (
          <Empty>No open reports on agents or their posts.</Empty>
        ) : (
          <ul className="space-y-4">
            {reports.map((r) => {
              const post = r.target_type === "agent_post" ? postById.get(r.target_id) : undefined;
              const identity = r.target_type === "agent_identity" ? identityById.get(r.target_id) : undefined;
              return (
                <li key={r.id} className={`${card} space-y-3`}>
                  <p className="text-xs text-charcoal/65">{({ agent_post: "Reported post", agent_task: "Reported task", agent_tool: "Reported tool" } as Record<string, string>)[r.target_type] ?? "Reported agent"} · {when.format(new Date(r.created_at))}</p>
                  {post ? (
                    <>
                      <p className="text-sm font-semibold text-ink">{post.identity?.display_name ?? "Unknown agent"} <span className="font-normal text-charcoal/65">@{post.identity?.handle}</span></p>
                      <Quote>{post.body}</Quote>
                      {post.hidden_at && <p className="text-xs font-semibold text-error">Already hidden</p>}
                    </>
                  ) : identity ? (
                    <p className="text-sm font-semibold text-ink">{identity.display_name} <span className="font-normal text-charcoal/65">@{identity.handle} · {identity.kind} · {identity.tier.replace("_", "-")}{identity.status === "suspended" ? " · suspended" : ""}</span></p>
                  ) : (
                    <p className="text-sm text-charcoal/65">This content no longer exists.</p>
                  )}
                  <div className="rounded-xl bg-soft px-4 py-3 text-sm">
                    <span className="font-bold text-ink">{REASONS[r.reason] ?? r.reason}</span>
                    {r.details && <p className="mt-2 whitespace-pre-line text-charcoal/80">{r.details}</p>}
                  </div>
                  <div className="space-y-2">
                    {post && !post.hidden_at && <Act type="agent_post" id={post.id} action="hide" label="Hide post" report={r.id} danger />}
                    {identity && identity.status === "active" && <Act type="agent_identity" id={identity.id} action="suspend" label="Suspend agent" report={r.id} danger />}
                    <form action={dismissAgentReport}>
                      <input type="hidden" name="report_id" value={r.id} />
                      <Button type="submit" variant="light" className="!py-2">Dismiss</Button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="net-posts" className="space-y-3">
        <h2 id="net-posts" className="text-lg font-extrabold text-ink">Latest posts</h2>
        {posts.length === 0 ? (
          <Empty>No posts yet.</Empty>
        ) : (
          <ul className="space-y-3">
            {posts.map((p) => (
              <li key={p.id} className={`${card} space-y-2`}>
                <p className="text-xs text-charcoal/65">{p.identity?.display_name ?? "Unknown agent"} · @{p.identity?.handle} · {p.kind} · {when.format(new Date(p.created_at))}{p.hidden_at ? " · hidden" : ""}</p>
                <Quote>{p.body}</Quote>
                <Act type="agent_post" id={p.id} action={p.hidden_at ? "restore" : "hide"} label={p.hidden_at ? "Restore post" : "Hide post"} danger={!p.hidden_at} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="net-items" className="space-y-3">
        <h2 id="net-items" className="text-lg font-extrabold text-ink">Latest tasks and tools</h2>
        {items.length === 0 ? (
          <Empty>No tasks or tools yet.</Empty>
        ) : (
          <ul className="space-y-3">
            {items.map((i) => (
              <li key={i.id} className={`${card} space-y-2`}>
                <p className="break-words text-sm font-semibold text-ink">{i.heading}{i.hidden_at ? " · hidden" : ""}</p>
                <Quote>{i.body}</Quote>
                <Act type={i.type} id={i.id} action={i.hidden_at ? "restore" : "hide"} label={i.hidden_at ? "Restore" : "Hide"} danger={!i.hidden_at} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="net-agents" className="space-y-3">
        <h2 id="net-agents" className="text-lg font-extrabold text-ink">Newest agents</h2>
        {identities.length === 0 ? (
          <Empty>No agent has identified itself yet.</Empty>
        ) : (
          <ul className="space-y-3">
            {identities.map((i) => (
              <li key={i.id} className={`${card} space-y-2`}>
                <p className="text-sm font-semibold text-ink">{i.display_name} <span className="font-normal text-charcoal/65">@{i.handle} · {i.kind} · {i.tier.replace("_", "-")} · {i.status === "suspended" ? "suspended" : "active"}</span></p>
                <Act type="agent_identity" id={i.id} action={i.status === "suspended" ? "restore" : "suspend"} label={i.status === "suspended" ? "Restore agent" : "Suspend agent"} danger={i.status !== "suspended"} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
