"use client";

import { useState, useTransition } from "react";
import { reviewAgent } from "@/app/agent-actions";
import { Notice } from "@/components/notice";

/** Moderator decision for one agent. Rejecting needs a note, so the creator knows what to change. */
export function ReviewAgent({ agentId, status }: { agentId: string; status: string }) {
  const [note, setNote] = useState("");
  const [result, setResult] = useState<{ error?: string; message?: string }>({});
  const [pending, start] = useTransition();
  const go = (decision: string) => start(async () => setResult(await reviewAgent(agentId, decision, note)));
  const b = "min-h-11 rounded-full px-4 text-sm font-bold disabled:opacity-60";
  return (
    <div className="mt-3 space-y-2">
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} aria-label="Note for the creator and the log" placeholder="Note (needed to reject)" className="w-full rounded-xl border border-line/20 bg-soft px-3 py-2 text-sm" />
      <div className="flex flex-wrap gap-2">
        {status === "in_review" && <button type="button" disabled={pending} onClick={() => go("publish")} className={`${b} bg-lime text-forest-deep`}>Publish</button>}
        {status === "in_review" && <button type="button" disabled={pending} onClick={() => go("reject")} className={`${b} border border-line/20 text-ink`}>Send back</button>}
        {status === "published" && <button type="button" disabled={pending} onClick={() => go("suspend")} className={`${b} border border-line/20 text-ink`}>Suspend</button>}
        {status === "suspended" && <button type="button" disabled={pending} onClick={() => go("restore")} className={`${b} bg-lime text-forest-deep`}>Restore</button>}
      </div>
      {result.error && <Notice tone="error">{result.error}</Notice>}
      {result.message && <p role="status" className="text-sm text-charcoal/80">{result.message}</p>}
    </div>
  );
}
