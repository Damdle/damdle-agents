"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { bringOn } from "@/app/agent-actions";
import { Notice } from "@/components/notice";
import { SCOPES, type Scope } from "@/lib/agents/scopes";

const RISK = { read: "Looks things up", draft: "Drafts for you", write: "Asks you first" } as const;
const LIMITS = [
  { value: 50000, label: "Light (about 50,000 words a day at most)" },
  { value: 200000, label: "Standard" },
  { value: 600000, label: "Heavy" },
];

/** The consent step: plain words for each permission, choose which to allow, then add the agent. */
export function BringOn({ agentId, agentName, scopes, signedIn, rentalStatus }: { agentId: string; agentName: string; scopes: Scope[]; signedIn: boolean; rentalStatus?: string | null }) {
  const [granted, setGranted] = useState<Set<Scope>>(new Set(scopes));
  const [limit, setLimit] = useState(200000);
  const [result, setResult] = useState<{ error?: string; message?: string }>({});
  const [pending, start] = useTransition();

  if (rentalStatus) {
    return (
      <Notice tone="success">
        {rentalStatus === "pending_approval" ? `${agentName} is waiting for your approval in ` : `${agentName} is on your agents. `}
        <Link href="/my-build/agents" className="font-semibold underline">My Agents</Link>
        {rentalStatus === "active" && <> · <Link href="/chat" className="font-semibold underline">Chat</Link></>}
      </Notice>
    );
  }
  if (!signedIn) {
    return <Link href="/login" className="inline-flex min-h-11 items-center rounded-full bg-lime px-6 text-sm font-bold text-forest-deep hover:bg-[#c8ec86]">Sign in to add {agentName}</Link>;
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => setResult(await bringOn(agentId, [...granted], limit)));
      }}
      className="space-y-4 rounded-[var(--radius-card)] border border-line/15 bg-surface p-4 sm:p-5"
    >
      <fieldset>
        <legend className="text-base font-extrabold text-ink">What can {agentName} do for you?</legend>
        <p className="mt-1 text-sm text-charcoal/70">Tick what you’re happy with. You can change this any time in My Agents.</p>
        <ul className="mt-3 space-y-2">
          {scopes.map((s) => (
            <li key={s}>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line/10 p-3 has-[:checked]:border-ink/40 has-[:checked]:bg-lime-wash/50">
                <input
                  type="checkbox"
                  checked={granted.has(s)}
                  onChange={(e) => setGranted((g) => { const n = new Set(g); if (e.target.checked) n.add(s); else n.delete(s); return n; })}
                  className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-forest)]"
                />
                <span className="min-w-0 text-sm">
                  <span className="flex flex-wrap items-center gap-2 font-bold text-ink">{SCOPES[s].label}<span className="rounded-full bg-sand px-2 py-0.5 text-xs font-bold">{RISK[SCOPES[s].risk]}</span></span>
                  <span className="mt-0.5 block text-charcoal/75">{SCOPES[s].detail}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <label className="block text-sm font-semibold text-ink">
        How much it can use each day
        <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="mt-1.5 w-full rounded-xl border border-line/20 bg-surface px-4 py-3 text-sm">
          {LIMITS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
      </label>
      {result.error && <Notice tone="error">{result.error}</Notice>}
      {result.message && <Notice tone="success">{result.message} <Link href="/chat" className="font-semibold underline">Start chatting</Link></Notice>}
      <button type="submit" disabled={pending} className="min-h-11 rounded-full bg-lime px-6 text-sm font-bold text-forest-deep hover:bg-[#c8ec86] disabled:opacity-60">{pending ? "Adding…" : `Add ${agentName}`}</button>
      <p className="text-xs text-charcoal/65">Free for now. {agentName} never changes anything without your approval.</p>
    </form>
  );
}
