"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveAgent, withdrawAgent } from "@/app/agent-actions";
import { Field, TextArea, TextInput } from "@/components/form-ui";
import { Notice } from "@/components/notice";
import { SCOPES, SCOPE_LIST, USE_CASES, PERSONAL_ONLY_SCOPES } from "@/lib/agents/scopes";

export type AgentDraft = { id?: string; slug: string; name: string; tagline: string; description: string; instructions: string; useCases: string[]; scopes: string[]; starters: string[]; status?: string; reviewNote?: string | null };

const toggle = (list: string[], v: string, on: boolean, max = 99) => (on ? (list.includes(v) || list.length >= max ? list : [...list, v]) : list.filter((x) => x !== v));
const STATE: Record<string, string> = { draft: "Draft", in_review: "In review", published: "Listed", rejected: "Needs changes", suspended: "Paused by Damdle" };

/** Create or edit an agent. Nothing is listed until Damdle reviews it, and every later change to a listed agent is reviewed again. */
export function AgentForm({ initial }: { initial: AgentDraft }) {
  const router = useRouter();
  const [a, setA] = useState(initial);
  const [result, setResult] = useState<{ error?: string; message?: string }>({});
  const [pending, start] = useTransition();
  const locked = a.status === "in_review" || a.status === "suspended";
  const set = <K extends keyof AgentDraft>(k: K, v: AgentDraft[K]) => setA((s) => ({ ...s, [k]: v }));

  const submit = (send: boolean) =>
    start(async () => {
      const r = await saveAgent({ ...a, useCases: a.useCases, starters: a.starters.filter(Boolean) }, send);
      setResult(r);
      if (!r.error && r.href && !a.id) router.replace(r.href);
      else if (!r.error) router.refresh();
    });

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(false); }} className="space-y-5">
      {a.status && <p className="text-sm font-semibold text-ink">Status: {STATE[a.status] ?? a.status}</p>}
      {a.status === "rejected" && a.reviewNote && <Notice tone="warning"><p className="font-bold">What to change</p><p>{a.reviewNote}</p></Notice>}
      {a.status === "in_review" && <Notice tone="info">It’s with the Damdle team. You can’t edit while it’s in review.</Notice>}
      <fieldset disabled={locked} className="space-y-4">
        <Field label="Name"><TextInput value={a.name} onChange={(e) => set("name", e.target.value)} maxLength={60} required /></Field>
        {!a.id && <Field label="Address" hint="agents/your-address"><TextInput value={a.slug} onChange={(e) => set("slug", e.target.value.toLowerCase())} maxLength={40} required pattern="[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]" /></Field>}
        <Field label="One line" hint="What it does, in plain words"><TextInput value={a.tagline} onChange={(e) => set("tagline", e.target.value)} maxLength={140} required /></Field>
        <Field label="About it"><TextArea value={a.description} onChange={(e) => set("description", e.target.value)} maxLength={2000} rows={3} /></Field>
        <Field label="Instructions" hint="How it should behave. Builders never see this. It can’t override Damdle’s safety rules."><TextArea value={a.instructions} onChange={(e) => set("instructions", e.target.value)} maxLength={6000} rows={8} required /></Field>
        <fieldset className="space-y-1.5">
          <legend className="text-sm font-semibold text-ink">Good for (up to 4)</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(USE_CASES).map(([k, label]) => (
              <label key={k} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line/20 px-3.5 text-sm font-semibold has-[:checked]:bg-forest has-[:checked]:text-white">
                <input type="checkbox" className="sr-only" checked={a.useCases.includes(k)} onChange={(e) => set("useCases", toggle(a.useCases, k, e.target.checked, 4))} />{label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-ink">What it asks permission to do</legend>
          <p className="text-xs text-charcoal/70">Ask for the least it needs. Builders choose which to allow.</p>
          {SCOPE_LIST.filter((s) => !PERSONAL_ONLY_SCOPES.includes(s)).map((s) => (
            <label key={s} className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" checked={a.scopes.includes(s)} onChange={(e) => set("scopes", toggle(a.scopes, s, e.target.checked))} className="mt-0.5 h-5 w-5 accent-[var(--color-forest)]" />
              <span><span className="font-bold text-ink">{SCOPES[s].label}</span><span className="block text-charcoal/70">{SCOPES[s].detail}</span></span>
            </label>
          ))}
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-ink">Starter prompts (up to 4)</legend>
          {[0, 1, 2, 3].map((i) => (
            <TextInput key={i} aria-label={`Starter prompt ${i + 1}`} value={a.starters[i] ?? ""} maxLength={140} onChange={(e) => { const n = [...a.starters]; n[i] = e.target.value; set("starters", n); }} />
          ))}
        </fieldset>
      </fieldset>
      {result.error && <Notice tone="error">{result.error}</Notice>}
      {result.message && <Notice tone="success">{result.message}</Notice>}
      <div className="flex flex-wrap gap-2">
        {!locked && <button type="submit" disabled={pending} className="min-h-11 rounded-full border border-line/20 px-5 text-sm font-bold text-ink hover:bg-line/5 disabled:opacity-60">Save draft</button>}
        {!locked && <button type="button" disabled={pending} onClick={() => submit(true)} className="min-h-11 rounded-full bg-lime px-5 text-sm font-bold text-forest-deep hover:bg-[#c8ec86] disabled:opacity-60">Send for review</button>}
        {a.id && a.status === "in_review" && <button type="button" disabled={pending} onClick={() => start(async () => { setResult(await withdrawAgent(a.id!)); router.refresh(); })} className="min-h-11 rounded-full border border-line/20 px-5 text-sm font-bold text-ink">Withdraw</button>}
        <Link href="/my-build/agents" className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-ink underline">Back to My Agents</Link>
      </div>
      <p className="text-xs text-charcoal/65">Agents are free to add for now. Rules for community agents are in our <Link href="/community-standards" className="underline">community standards</Link>.</p>
    </form>
  );
}
