"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { useOverlay } from "@/lib/use-overlay";
import { setMode } from "@/app/mode-actions";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Icon } from "@/components/icons/icon";
import { LogoMark } from "@/components/logo";

export type RailCrew = { slug: string; name: string; avatar: string | null };
export type RailChat = { id: string; title: string; agent: string };

/**
 * Agent mode: Damdle with chat as the whole product. No tab bars and no page chrome, just a rail (a drawer on phones)
 * with your agents, your chats and the way back to classic Damdle, and the conversation filling the rest.
 */
export function AgentShell({ crew, chats, waiting, name, children }: { crew: RailCrew[]; chats: RailChat[]; waiting: number; name: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const params = useSearchParams();
  const activeChat = params.get("c");
  const activeAgent = params.get("agent");

  const drawer = useRef<HTMLElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useOverlay(open, close, drawer);

  const link = "flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-semibold";
  const rail = (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <Link href="/agent" className="inline-flex items-center gap-2" aria-label="Damdle agent mode home">
          <LogoMark className="h-8 w-auto" />
          <span className="text-lg font-extrabold text-ink">Damdle</span>
          <span className="rounded-full bg-forest px-2 py-0.5 text-xs font-bold text-lime">Agent</span>
        </Link>
      </div>
      <Link href="/agent?new=1" className={`${link} bg-lime text-forest-deep hover:bg-[#c8ec86]`}>
        <Icon name="edit" className="h-5 w-5" /> New chat
      </Link>

      <nav aria-label="Your agents">
        <p className="px-3 pb-1 text-sm font-bold text-charcoal/60">Your agents</p>
        <ul>
          {crew.map((c) => (
            <li key={c.slug}>
              <Link href={`/agent?agent=${c.slug}`} aria-current={activeAgent === c.slug ? "page" : undefined} className={`${link} ${activeAgent === c.slug ? "bg-lime-wash text-ink" : "text-charcoal/85 hover:bg-line/5"}`}>
                <AgentAvatar name={c.name} src={c.avatar} size={28} />
                {c.name}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/agents" className={`${link} text-charcoal/75 hover:bg-line/5`}><Icon name="search" className="h-5 w-5" /> Find more agents</Link>
          </li>
        </ul>
      </nav>

      {chats.length > 0 && (
        <nav aria-label="Recent chats" className="min-h-0">
          <p className="px-3 pb-1 text-sm font-bold text-charcoal/60">Recent</p>
          <ul>
            {chats.map((c) => (
              <li key={c.id}>
                <Link href={`/agent?c=${c.id}`} aria-current={activeChat === c.id ? "page" : undefined} className={`flex min-h-11 flex-col justify-center rounded-xl px-3 text-sm ${activeChat === c.id ? "bg-lime-wash font-bold text-ink" : "text-charcoal/85 hover:bg-line/5"}`}>
                  <span className="truncate">{c.title}</span>
                  <span className="text-xs text-charcoal/55">{c.agent}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div className="mt-auto space-y-1 border-t border-line/10 pt-3">
        <Link href="/my-build/agents" className={`${link} text-charcoal/85 hover:bg-line/5`}>
          My Agents {waiting > 0 && <span className="ml-auto rounded-full bg-lime px-2 py-0.5 text-xs font-extrabold text-forest-deep">{waiting}<span className="sr-only"> waiting for you</span></span>}
        </Link>
        <form action={setMode.bind(null, "classic")}>
          <button type="submit" className={`${link} w-full text-charcoal/85 hover:bg-line/5`}><Icon name="back" className="h-5 w-5" /> Classic Damdle</button>
        </form>
        <p className="px-3 pt-1 text-xs text-charcoal/60">Signed in as {name}</p>
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh bg-soft">
      <aside aria-label="Agent mode" className="hidden w-72 shrink-0 border-r border-line/10 bg-surface md:block">{rail}</aside>
      {open && <div className="fixed inset-0 z-40 bg-charcoal/30 md:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <aside ref={drawer} id="agent-rail" aria-label="Agent mode" className={`fixed inset-y-0 left-0 z-50 w-[85%] max-w-xs border-r border-line/10 bg-surface transition-transform md:hidden ${open ? "translate-x-0" : "-translate-x-full"}`} inert={!open} onClick={(e) => { if ((e.target as HTMLElement).closest("a, button[type=submit]")) setOpen(false); }}>{rail}</aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-2 border-b border-line/10 bg-surface px-2 py-1.5 md:hidden">
          <button type="button" aria-expanded={open} aria-controls="agent-rail" onClick={() => setOpen(true)} className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-line/5">
            <Icon name="menu" className="h-6 w-6" /><span className="sr-only">Open menu</span>
          </button>
          <span className="inline-flex items-center gap-2 text-base font-extrabold text-ink"><LogoMark className="h-7 w-auto" />Damdle <span className="rounded-full bg-forest px-2 py-0.5 text-xs font-bold text-lime">Agent</span></span>
          <Link href="/agent?new=1" className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-line/5"><Icon name="edit" className="h-5 w-5" /><span className="sr-only">New chat</span></Link>
        </header>
        <main className="min-h-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
