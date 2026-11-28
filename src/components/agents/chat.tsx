"use client";

import Link from "next/link";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { approveAction, declineAction } from "@/app/agent-actions";
import { Icon, type IconName } from "@/components/icons/icon";
import { Notice } from "@/components/notice";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { chatErrorMessage, toolLabel } from "@/lib/agents/labels";
import { renderAgentMarkdown } from "@/lib/agents/markdown";

export type ChatAgent = { slug: string; name: string; avatar: string | null; starters: string[] };
export type ActionStatuses = Record<string, "proposed" | "declined" | "executed" | "failed" | "expired">;

type Item = { type?: string; id?: string; title?: string; subtitle?: string; summary?: string; href?: string; external?: string | null; badges?: string[] };
type ToolPart = { type: string; toolCallId: string; state: string; output?: unknown };

/** Pull what a tool returned out of the wrapper the server puts around it. */
function readOutput(output: unknown): { items: Item[]; proposal: { actionId: string; summary: string } | null; error: string | null; text: string | null } {
  const o = (output ?? {}) as Record<string, unknown>;
  if (typeof o.error === "string") return { items: [], proposal: null, error: o.error, text: null };
  if (o.status === "proposed" && typeof o.actionId === "string") return { items: [], proposal: { actionId: o.actionId, summary: String(o.summary ?? "") }, error: null, text: null };
  const data = (o.data ?? o) as { items?: Item[]; draft?: string; text?: string };
  return { items: Array.isArray(data.items) ? data.items.slice(0, 6) : [], proposal: null, error: null, text: typeof data.draft === "string" ? data.draft : null };
}

function ResultCards({ items }: { items: Item[] }) {
  if (!items.length) return null;
  return (
    <ul className="mt-2 grid gap-2">
      {items.map((i, n) => (
        <li key={`${i.id ?? n}`} className="rounded-xl border border-line/10 bg-surface p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {i.href ? <Link href={i.href} className="text-sm font-bold text-ink underline-offset-2 hover:underline">{i.title}</Link> : <p className="text-sm font-bold text-ink">{i.title}</p>}
              {i.subtitle && <p className="text-xs text-charcoal/65">{i.subtitle}</p>}
            </div>
            {i.badges?.map((b) => <span key={b} className="shrink-0 rounded-full bg-lime-wash px-2 py-0.5 text-xs font-bold text-ink">{b}</span>)}
          </div>
          {i.summary && <p className="mt-1 text-xs text-charcoal/80">{i.summary}</p>}
          {i.external && (
            <a href={i.external} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-ink underline">
              Open their site <Icon name="external-link" className="h-3 w-3" /><span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

function ApprovalCard({ actionId, summary, status }: { actionId: string; summary: string; status?: string }) {
  const [state, setState] = useState<{ phase: "waiting" | "approved" | "declined" | "failed"; message?: string; href?: string | null }>(() => ({
    phase: status === "executed" ? "approved" : status === "declined" ? "declined" : status === "failed" || status === "expired" ? "failed" : "waiting",
  }));
  const [pending, start] = useTransition();
  const run = (fn: () => ReturnType<typeof approveAction>, ok: "approved" | "declined") =>
    start(async () => {
      const r = await fn();
      setState(r.error ? { phase: "failed", message: r.error } : { phase: ok, message: r.message, href: r.href });
    });

  return (
    <div className="mt-2 rounded-xl border border-line/20 bg-surface p-3" role="group" aria-label="Approval needed">
      <p className="text-sm font-bold text-charcoal/60">{state.phase === "waiting" ? "Needs your OK" : state.phase === "approved" ? "Approved" : state.phase === "declined" ? "Declined" : "Didn’t go through"}</p>
      <p className="mt-1 text-sm text-ink">{summary}</p>
      {state.phase === "waiting" && (
        <div className="mt-2.5 flex gap-2">
          <button type="button" disabled={pending} onClick={() => run(() => approveAction(actionId), "approved")} className="min-h-11 rounded-full bg-lime px-4 text-sm font-bold text-forest-deep hover:bg-[#c8ec86] disabled:opacity-60">Approve</button>
          <button type="button" disabled={pending} onClick={() => run(() => declineAction(actionId), "declined")} className="min-h-11 rounded-full border border-line/20 px-4 text-sm font-bold text-ink hover:bg-line/5 disabled:opacity-60">Decline</button>
        </div>
      )}
      {state.message && <p role="status" className="mt-2 text-sm text-charcoal/80">{state.message}</p>}
      {state.href && <Link href={state.href} className="mt-1 inline-block text-sm font-semibold text-ink underline">See it</Link>}
    </div>
  );
}

/** The agent's words as formatted text. Rendered by a sanitising Markdown renderer (no HTML, no images, safe links only). */
function AgentText({ text }: { text: string }) {
  const html = useMemo(() => renderAgentMarkdown(text), [text]);
  return <div className="agent-md" dangerouslySetInnerHTML={{ __html: html }} />;
}

function Message({ m, statuses, working, canvas, agent }: { m: UIMessage; statuses: ActionStatuses; working: boolean; canvas: boolean; agent: ChatAgent }) {
  const mine = m.role === "user";
  return (
    <li className={`flex gap-3 ${mine ? "justify-end" : "justify-start"}`}>
      {canvas && !mine && <AgentAvatar name={agent.name} src={agent.avatar} size={36} />}
      <div className={`${canvas ? "min-w-0 max-w-[88%] text-[15px] leading-relaxed" : "max-w-[92%] text-sm"} rounded-2xl px-3.5 py-2.5 ${mine ? "bg-forest text-white" : canvas ? "text-ink" : "bg-surface text-ink ring-1 ring-line/10"}`}>
        {m.parts.map((p, i) => {
          if (p.type === "text") return mine ? <p key={i} className="whitespace-pre-wrap break-words">{p.text}</p> : <AgentText key={i} text={p.text} />;
          if (p.type.startsWith("tool-")) {
            const t = p as unknown as ToolPart;
            const name = t.type.slice(5);
            if (t.state !== "output-available") {
              return (
                <p key={t.toolCallId} className="my-1 inline-flex items-center gap-1.5 rounded-full bg-lime-wash px-2.5 py-1 text-xs font-semibold text-ink">
                  <span aria-hidden className={working ? "animate-pulse" : ""}>●</span>{toolLabel(name)}…
                </p>
              );
            }
            const r = readOutput(t.output);
            return (
              <div key={t.toolCallId}>
                {r.error && <p className="my-1 text-xs text-charcoal/65">{toolLabel(name)}: {r.error}</p>}
                {r.proposal && <ApprovalCard actionId={r.proposal.actionId} summary={r.proposal.summary} status={statuses[r.proposal.actionId]} />}
                <ResultCards items={r.items} />
              </div>
            );
          }
          return null;
        })}
      </div>
    </li>
  );
}

/**
 * The chat. Streams the reply, shows what the agent is doing as plain chips, shows results as cards, and shows every
 * change the agent proposes as an approval card. The agent is always labelled as an agent.
 */
export function Chat({
  agent,
  conversationId,
  initialMessages = [],
  statuses = {},
  page,
  configured,
  compact = false,
  canvas = false,
  greeting,
  suggestions = [],
  onConversation,
}: {
  agent: ChatAgent;
  conversationId?: string;
  initialMessages?: UIMessage[];
  statuses?: ActionStatuses;
  page?: string;
  configured: boolean;
  compact?: boolean;
  /** Agent mode: the conversation is the whole screen. */
  canvas?: boolean;
  greeting?: string;
  suggestions?: { label: string; prompt: string; icon: IconName }[];
  onConversation?: (id: string) => void;
}) {
  const [conv, setConv] = useState(conversationId);
  useEffect(() => {
    if (conv && conv !== conversationId) onConversation?.(conv);
  }, [conv, conversationId, onConversation]);
  const [text, setText] = useState("");
  const bottom = useRef<HTMLDivElement>(null);

  const [transport] = useState(
    () =>
      new DefaultChatTransport({
        api: "/api/agent/chat",
        fetch: async (input, init) => {
          const res = await fetch(input, init);
          const id = res.headers.get("X-Conversation-Id");
          if (id) setConv(id);
          if (!res.ok) throw new Error(await res.text());
          return res;
        },
      }),
  );
  const { messages, sendMessage, status, error, stop } = useChat({ transport, messages: initialMessages });
  const busy = status === "submitted" || status === "streaming";
  const err = error ? chatErrorMessage(error.message) : null;

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages, status]);

  const send = (value: string) => {
    const v = value.trim();
    if (!v || busy || !configured) return;
    setText("");
    void sendMessage({ text: v }, { body: { conversationId: conv, agent: agent.slug, page } });
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex-1 overflow-y-auto px-3 py-3 sm:px-4" role="log" aria-live="polite" aria-label={`Chat with ${agent.name}`}>
       <div className={canvas ? "mx-auto w-full max-w-3xl" : ""}>
        {messages.length === 0 && canvas ? (
          <div className="flex min-h-[50dvh] flex-col justify-center gap-5 py-6">
            <div>
              <AgentAvatar name={agent.name} src={agent.avatar} size={48} />
              <h1 className="mt-3 text-2xl font-extrabold leading-tight text-ink sm:text-3xl">{greeting ?? "What are we building next?"}</h1>
            </div>
            <ul className="flex flex-wrap gap-2">
              {suggestions.slice(0, 4).map((sg) => (
                <li key={sg.label}>
                  <button type="button" disabled={!configured} onClick={() => send(sg.prompt)} className="inline-flex min-h-11 items-center rounded-full border border-line/20 bg-surface px-4 text-left text-sm font-semibold text-ink transition hover:border-ink/40 disabled:opacity-60">
                    {sg.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-start gap-3">
            <div className="flex items-center gap-3">
              <AgentAvatar name={agent.name} src={agent.avatar} size={compact ? 44 : 56} />
              <div>
                <p className="text-base font-extrabold text-ink">{agent.name} <span className="ml-1 rounded-full border border-line/20 px-2 py-0.5 text-xs font-bold text-charcoal/70">Agent</span></p>
                <p className="text-sm text-charcoal/75">What are we building next?</p>
              </div>
            </div>
            {agent.starters.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {agent.starters.map((s) => (
                  <li key={s}>
                    <button type="button" disabled={!configured} onClick={() => send(s)} className="min-h-11 rounded-full border border-line/20 px-3.5 text-left text-sm font-semibold text-ink hover:bg-line/5 disabled:opacity-50">{s}</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <ul className="space-y-3">
            {messages.map((m, i) => <Message key={m.id} m={m} statuses={statuses} working={busy && i === messages.length - 1} canvas={canvas} agent={agent} />)}
          </ul>
        )}
        {status === "submitted" && <p className="mt-3 text-xs text-charcoal/60" role="status">{agent.name} is thinking…</p>}
        <div ref={bottom} />
       </div>
      </div>

      <div className={canvas ? "bg-soft px-3 pb-3 pt-1 sm:px-4 sm:pb-5" : "border-t border-line/10 bg-surface p-3"}>
       <div className={canvas ? "mx-auto w-full max-w-3xl" : ""}>
        {!configured && <p role="status" className="mb-2 text-sm text-charcoal/70">Agents aren’t switched on yet.</p>}
        {err && configured && <Notice tone={err.kind === "not_configured" ? "info" : "warning"} className="mb-2">{err.text}</Notice>}
        <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex items-end gap-2">
          <label className="sr-only" htmlFor={`chat-${compact ? "panel" : "page"}`}>Message {agent.name}</label>
          <textarea
            id={`chat-${compact ? "panel" : "page"}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }}
            rows={1}
            maxLength={4000}
            disabled={!configured}
            placeholder={`Ask ${agent.name}…`}
            className={`max-h-40 flex-1 resize-none ${canvas ? "min-h-14 rounded-2xl bg-surface px-4 py-4 text-base shadow-sm" : "min-h-11 rounded-xl bg-soft px-3.5 py-2.5 text-sm"} border border-line/15 outline-none focus:border-ink focus:ring-2 focus:ring-river/40 disabled:opacity-60`}
          />
          {busy ? (
            <button type="button" onClick={() => void stop()} className="min-h-11 rounded-full border border-line/20 px-4 text-sm font-bold text-ink">Stop</button>
          ) : (
            <button type="submit" disabled={!text.trim() || !configured} className="min-h-11 rounded-full bg-lime px-5 text-sm font-bold text-forest-deep hover:bg-[#c8ec86] disabled:opacity-50">Send</button>
          )}
        </form>
        {messages.length === 0 && <p className="mt-2 text-center text-xs text-charcoal/60">Agents can make mistakes, and ask before changing anything.</p>}
       </div>
      </div>
    </div>
  );
}
