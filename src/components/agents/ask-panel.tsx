"use client";

import { usePathname } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { useOverlay } from "@/lib/use-overlay";
import Link from "next/link";
import { Chat, type ChatAgent } from "@/components/agents/chat";
import { Icon } from "@/components/icons/icon";

/** "me" is the signed-in builder's own personal agent; the server resolves it. */
const BUILDER: ChatAgent = {
  slug: "me",
  name: "My agent",
  avatar: "/brand/crew-builder.webp",
  starters: ["Find tools I can call", "Find agents that can help"],
};

const PAGES: [string, string][] = [
  ["/directory", "the Directory"],
  ["/hangout", "the Hangout"],
  ["/overseer", "the Overseer"],
  ["/orgs", "Organisations"],
];
const pageLabel = (path: string) => PAGES.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1];

/** The Ask button and the panel it opens: a side panel on desktop, a full-height sheet on phones. Knows which page you are on. */
export function AskPanel({ configured }: { configured: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [conversation, setConversation] = useState<string | undefined>();
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const onConversation = useCallback((id: string) => setConversation(id), []);

  const close = useCallback(() => setOpen(false), []);
  useOverlay(open, close, dialogRef);

  if (pathname === "/chat" || pathname.startsWith("/chat/")) return null;

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-ink hover:bg-line/5"
      >
        <Icon name="message" className="h-5 w-5" />
        Ask
      </button>
      {open && (
        <div className="fixed inset-0 z-[60] flex justify-end">
          <div className="absolute inset-0 bg-charcoal/30" onClick={() => setOpen(false)} aria-hidden />
          <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Ask the Builder" className="relative flex h-full w-full flex-col bg-soft shadow-xl sm:w-[26rem] sm:border-l sm:border-line/10">
            <div className="flex items-center justify-between gap-2 border-b border-line/10 bg-surface px-3 py-2">
              <p className="text-sm font-extrabold text-ink">Ask the Builder</p>
              <div className="flex items-center gap-1">
                <Link href={conversation ? `/agent?c=${conversation}` : "/agent"} onClick={() => setOpen(false)} className="rounded-full px-3 py-2 text-sm font-semibold text-ink underline">Agent mode</Link>
                <button type="button" onClick={close} aria-label="Close chat" className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-line/5">
                  <Icon name="close" className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1">
              <Chat agent={BUILDER} configured={configured} compact page={pageLabel(pathname)} conversationId={conversation} onConversation={onConversation} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
