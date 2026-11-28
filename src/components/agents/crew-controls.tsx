"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { disconnectApp } from "@/app/oauth-actions";
import { approveAction, declineAction, decideRentalRequest, setRentalStatus, updateRental, type AgentActionState } from "@/app/agent-actions";
import { Notice } from "@/components/notice";
import { SCOPES, type Scope } from "@/lib/agents/scopes";

/** A button that asks "Sure?" in place before doing something that can't be undone. No native pop-ups. */
export function ConfirmButton({ label, ask, onConfirm, disabled }: { label: string; ask: string; onConfirm: () => void; disabled?: boolean }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className={light} disabled={disabled} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <span role="group" aria-label={ask} className="inline-flex flex-wrap items-center gap-2">
      <span className="text-sm font-semibold text-ink">{ask}</span>
      <button type="button" className={primary} disabled={disabled} onClick={() => { setAsking(false); onConfirm(); }}>Yes</button>
      <button type="button" className={light} onClick={() => setAsking(false)}>Cancel</button>
    </span>
  );
}

const btn = "min-h-11 rounded-full px-4 text-sm font-bold disabled:opacity-60";
const primary = `${btn} bg-lime text-forest-deep hover:bg-[#c8ec86]`;
const light = `${btn} border border-line/20 text-ink hover:bg-line/5`;

function useAct() {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<AgentActionState>({});
  const act = (fn: () => Promise<AgentActionState>) => start(async () => setNote(await fn()));
  return { pending, note, act };
}
const Note = ({ note }: { note: AgentActionState }) => (note.error ? <Notice tone="error" className="mt-2">{note.error}</Notice> : note.message && !note.token ? <p role="status" className="mt-2 text-sm text-charcoal/80">{note.message}</p> : null);

export function RentalControls({ rentalId, status, declared, granted, limit }: { rentalId: string; status: string; declared: Scope[]; granted: Scope[]; limit: number }) {
  const { pending, note, act } = useAct();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<Set<Scope>>(new Set(granted));
  const [cap, setCap] = useState(limit);
  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-2">
        {status === "active" ? <button type="button" className={light} disabled={pending} onClick={() => act(() => setRentalStatus(rentalId, "paused"))}>Pause</button> : <button type="button" className={primary} disabled={pending} onClick={() => act(() => setRentalStatus(rentalId, "active"))}>Resume</button>}
        <button type="button" className={light} aria-expanded={open} onClick={() => setOpen((o) => !o)}>What it can do</button>
        <ConfirmButton label="Let go" ask="Let this agent go?" disabled={pending} onConfirm={() => act(() => setRentalStatus(rentalId, "ended"))} />
      </div>
      {open && (
        <form onSubmit={(e) => { e.preventDefault(); act(() => updateRental(rentalId, [...chosen], cap)); }} className="mt-3 space-y-2 rounded-xl border border-line/10 p-3">
          {declared.map((s) => (
            <label key={s} className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" checked={chosen.has(s)} onChange={(e) => setChosen((c) => { const n = new Set(c); if (e.target.checked) n.add(s); else n.delete(s); return n; })} className="mt-0.5 h-5 w-5 accent-[var(--color-forest)]" />
              <span><span className="font-bold text-ink">{SCOPES[s].label}</span><span className="block text-charcoal/70">{SCOPES[s].detail}</span></span>
            </label>
          ))}
          <label className="block text-sm font-semibold text-ink">Daily limit (tokens)
            <input type="number" min={1000} max={2000000} step={1000} value={cap} onChange={(e) => setCap(Number(e.target.value))} className="mt-1 w-full rounded-xl border border-line/20 bg-surface px-3 py-2 text-sm" />
          </label>
          <button type="submit" className={primary} disabled={pending}>Save</button>
        </form>
      )}
      <Note note={note} />
    </div>
  );
}

export function PendingRental({ rentalId, agentName, declared }: { rentalId: string; agentName: string; declared: Scope[] }) {
  const { pending, note, act } = useAct();
  const [chosen, setChosen] = useState<Set<Scope>>(new Set());
  return (
    <div className="mt-3 space-y-2">
      <p className="text-sm text-charcoal/80">One of your agents asked to add {agentName}. Pick what it may do, or decline.</p>
      {declared.map((s) => (
        <label key={s} className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" checked={chosen.has(s)} onChange={(e) => setChosen((c) => { const n = new Set(c); if (e.target.checked) n.add(s); else n.delete(s); return n; })} className="mt-0.5 h-5 w-5 accent-[var(--color-forest)]" />
          <span><span className="font-bold text-ink">{SCOPES[s].label}</span><span className="block text-charcoal/70">{SCOPES[s].detail}</span></span>
        </label>
      ))}
      <div className="flex gap-2">
        <button type="button" className={primary} disabled={pending} onClick={() => act(() => decideRentalRequest(rentalId, true, [...chosen]))}>Approve</button>
        <button type="button" className={light} disabled={pending} onClick={() => act(() => decideRentalRequest(rentalId, false))}>Decline</button>
      </div>
      <Note note={note} />
    </div>
  );
}

export function ProposalControls({ actionId }: { actionId: string }) {
  const { pending, note, act } = useAct();
  return (
    <div className="mt-2">
      <div className="flex gap-2">
        <button type="button" className={primary} disabled={pending} onClick={() => act(() => approveAction(actionId))}>Approve</button>
        <button type="button" className={light} disabled={pending} onClick={() => act(() => declineAction(actionId))}>Decline</button>
      </div>
      <Note note={note} />
    </div>
  );
}

export const CrewLink = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className="font-semibold text-ink underline">{children}</Link>;

export function DisconnectApp({ clientId, name }: { clientId: string; name: string }) {
  const { pending, note, act } = useAct();
  return (
    <>
      <ConfirmButton label="Disconnect" ask={`Disconnect ${name}?`} disabled={pending} onConfirm={() => act(async () => disconnectApp(clientId))} />
      <Note note={note} />
    </>
  );
}
