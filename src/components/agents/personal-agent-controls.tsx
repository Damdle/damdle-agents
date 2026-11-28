"use client";

import { useState, useTransition } from "react";
import { addNote, deleteNote, saveAgentIdentity, setAgentListed, updateNote, type PersonalAgentState } from "@/app/personal-agent-actions";
import { Notice } from "@/components/notice";

const btn = "min-h-11 rounded-full px-5 text-sm font-bold disabled:opacity-60";
const primary = `${btn} bg-lime text-forest-deep hover:bg-[#c8ec86]`;
const light = `${btn} border border-line/20 text-ink hover:bg-line/5`;
const field = "mt-1.5 w-full rounded-xl border border-line/20 bg-surface px-4 py-3 text-sm outline-none focus:border-ink focus:ring-2 focus:ring-river/40";

function useAct() {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<PersonalAgentState>({});
  const act = (fn: () => Promise<PersonalAgentState>) => start(async () => setNote(await fn()));
  return { pending, note, act };
}
const Result = ({ note }: { note: PersonalAgentState }) =>
  note.error ? <Notice tone="error" className="mt-3">{note.error}</Notice> : note.message ? <p role="status" className="mt-3 text-sm text-charcoal/80">{note.message}</p> : null;

export function IdentityForm({ name, headline }: { name: string; headline: string }) {
  const { pending, note, act } = useAct();
  const [n, setN] = useState(name);
  const [h, setH] = useState(headline);
  return (
    <form onSubmit={(e) => { e.preventDefault(); act(() => saveAgentIdentity(n, h)); }} className="space-y-3">
      <label className="block text-sm font-semibold text-ink">Name
        <input value={n} onChange={(e) => setN(e.target.value)} maxLength={60} className={field} />
      </label>
      <label className="block text-sm font-semibold text-ink">What it does, in one line <span className="ml-1 text-xs font-normal text-charcoal/65">shown if you list it</span>
        <input value={h} onChange={(e) => setH(e.target.value)} maxLength={140} placeholder="Finds co-founders and tools for climate builds." className={field} />
      </label>
      <button type="submit" className={primary} disabled={pending}>Save</button>
      <Result note={note} />
    </form>
  );
}

export function ListingToggle({ listed, discoverable }: { listed: boolean; discoverable: boolean }) {
  const { pending, note, act } = useAct();
  return (
    <div>
      <p className="text-sm text-charcoal/80">
        {listed ? "Your agent is listed. Builders can find it, see who it works for and what it does, and ask to connect with you." : "Your agent is private. Only you can see it."}
      </p>
      {!discoverable && !listed && <p className="mt-2 text-sm text-charcoal/80">To list it, turn on “Let builders find me” in your Builder Profile first.</p>}
      <div className="mt-3">
        <button type="button" className={listed ? light : primary} disabled={pending || (!listed && !discoverable)} onClick={() => act(() => setAgentListed(!listed))}>
          {listed ? "Take it off the list" : "List my agent"}
        </button>
      </div>
      <Result note={note} />
    </div>
  );
}
type NoteRow = { id: string; kind: string; body: string; source: "owner" | "agent" };
const KIND_WORDS: Record<string, string> = { about_me: "About me", preference: "Preference", goal: "Goal" };

export function Notes({ notes }: { notes: NoteRow[] }) {
  const { pending, note, act } = useAct();
  const [kind, setKind] = useState("goal");
  const [body, setBody] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  return (
    <div className="space-y-3">
      {notes.length === 0 ? (
        <p className="text-sm text-charcoal/75">No notes yet. Tell your agent what matters to you, or add a note here. It reads these before it helps you.</p>
      ) : (
        <ul className="divide-y divide-line/10 rounded-[var(--radius-card)] border border-line/10 bg-surface">
          {notes.map((n) => (
            <li key={n.id} className="space-y-2 px-4 py-3 text-sm">
              {editing === n.id ? (
                <form onSubmit={(e) => { e.preventDefault(); act(async () => { const r = await updateNote(n.id, draft); if (!r.error) setEditing(null); return r; }); }} className="space-y-2">
                  <label className="block font-semibold text-ink">Edit note
                    <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} maxLength={400} className={field} />
                  </label>
                  <div className="flex gap-2">
                    <button type="submit" className={primary} disabled={pending}>Save</button>
                    <button type="button" className={light} onClick={() => setEditing(null)}>Cancel</button>
                  </div>
                </form>
              ) : (
                <>
                  <p className="text-ink">{n.body}</p>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-charcoal/70">
                    <span className="font-bold">{KIND_WORDS[n.kind] ?? "Note"}</span>
                    <span>{n.source === "agent" ? "Written by your agent" : "Written by you"}</span>
                    <button type="button" className="min-h-11 font-semibold text-ink underline" onClick={() => { setEditing(n.id); setDraft(n.body); }}>Edit</button>
                    <button type="button" className="min-h-11 font-semibold text-ink underline" disabled={pending} onClick={() => act(() => deleteNote(n.id))}>Delete</button>
                  </p>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={(e) => { e.preventDefault(); act(async () => { const r = await addNote(kind, body); if (!r.error) setBody(""); return r; }); }} className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
          <label className="block text-sm font-semibold text-ink">Kind
            <select value={kind} onChange={(e) => setKind(e.target.value)} className={field}>
              {Object.entries(KIND_WORDS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold text-ink">New note
            <input value={body} onChange={(e) => setBody(e.target.value)} maxLength={400} placeholder="I'm looking for a technical co-founder who has shipped a mobile app." className={field} />
          </label>
        </div>
        <button type="submit" className={light} disabled={pending || body.trim().length < 3}>Add note</button>
      </form>
      <Result note={note} />
    </div>
  );
}

import { disconnectDelegation, saveDelegation, type DelegationState } from "@/app/delegation-actions";
import { SCOPES, SCOPE_LIST, type Scope } from "@/lib/agents/scopes";

export type AppRow = { id: string; name: string; scopes: Scope[]; can_act_alone: boolean; last_used_at: string | null };

function useDelegationAct() {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<DelegationState>({});
  const act = (fn: () => Promise<DelegationState>) => start(async () => setNote(await fn()));
  return { pending, note, act };
}

function ConnectedApp({ app }: { app: AppRow }) {
  const { pending, note, act } = useDelegationAct();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(app.name);
  const [chosen, setChosen] = useState<Set<Scope>>(new Set(app.scopes));
  const [asking, setAsking] = useState(false);
  const last = app.last_used_at ? new Date(app.last_used_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : "not yet";
  return (
    <li className="rounded-[var(--radius-card)] border border-line/10 bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-ink">{app.name} <span className="ml-1 rounded-full border border-line/20 px-2 py-0.5 text-xs font-bold text-charcoal/75">Connected app</span></p>
          <p className="text-xs text-charcoal/70">Can {app.scopes.length === 0 ? "do nothing yet" : `${app.scopes.filter((s) => SCOPES[s].risk === "write").length > 0 ? "look things up and propose notes" : "look things up"}`}. Always asks you first. Last used {last}.</p>
        </div>
        <button type="button" className={light} aria-expanded={open} onClick={() => setOpen((o) => !o)}>Manage</button>
      </div>
      {open && (
        <form onSubmit={(e) => { e.preventDefault(); act(() => saveDelegation(app.id, name, [...chosen])); }} className="mt-3 space-y-3 rounded-xl border border-line/10 p-3">
          <label className="block text-sm font-semibold text-ink">Name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={field} />
          </label>
          {([
            ["Look things up", SCOPE_LIST.filter((s) => SCOPES[s].risk !== "write")],
            ["Keep notes for you (waits for your approval)", SCOPE_LIST.filter((s) => SCOPES[s].risk === "write")],
          ] as const).map(([title, list]) => (
            <fieldset key={title} className="space-y-2">
              <legend className="text-sm font-bold text-ink">{title}</legend>
              {list.map((s) => (
                <label key={s} className="flex items-start gap-2.5 text-sm">
                  <input type="checkbox" checked={chosen.has(s)} onChange={(e) => setChosen((c) => { const n = new Set(c); if (e.target.checked) n.add(s); else n.delete(s); return n; })} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-forest)]" />
                  <span><span className="font-bold text-ink">{SCOPES[s].label}</span><span className="block text-charcoal/70">{SCOPES[s].detail}</span></span>
                </label>
              ))}
            </fieldset>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className={primary} disabled={pending}>Save</button>
            {asking ? (
              <span role="group" aria-label="Disconnect this app?" className="inline-flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-ink">Disconnect for good?</span>
                <button type="button" className={primary} disabled={pending} onClick={() => { setAsking(false); act(() => disconnectDelegation(app.id)); }}>Yes</button>
                <button type="button" className={light} onClick={() => setAsking(false)}>Cancel</button>
              </span>
            ) : (
              <button type="button" className={light} onClick={() => setAsking(true)}>Disconnect</button>
            )}
          </div>
        </form>
      )}
      {note.error ? <Notice tone="error" className="mt-3">{note.error}</Notice> : note.message ? <p role="status" className="mt-3 text-sm text-charcoal/80">{note.message}</p> : null}
    </li>
  );
}

export function ConnectedApps({ apps }: { apps: AppRow[] }) {
  if (apps.length === 0) {
    return <p className="text-sm text-charcoal/75">No apps connected yet. When you connect Claude, ChatGPT or another agent, it appears here with its own name and permissions. It starts out able to look things up, and nothing more.</p>;
  }
  return <ul className="space-y-3">{apps.map((a) => <ConnectedApp key={a.id} app={a} />)}</ul>;
}
