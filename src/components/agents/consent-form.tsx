"use client";

import { useState, useTransition } from "react";
import { decideConnection } from "@/app/oauth-actions";
import { Notice } from "@/components/notice";

export function ConsentForm({ authorizationId, clientName }: { authorizationId: string; clientName: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const go = (approve: boolean) =>
    start(async () => {
      const r = await decideConnection(authorizationId, approve);
      if (r.error) setError(r.error);
      else if (r.url) window.location.assign(r.url);
    });
  return (
    <div className="mt-6 space-y-3">
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={pending} onClick={() => go(true)} className="min-h-11 rounded-full bg-lime px-6 text-sm font-bold text-forest-deep hover:bg-[#c8ec86] disabled:opacity-60">
          {pending ? "Connecting…" : `Connect ${clientName}`}
        </button>
        <button type="button" disabled={pending} onClick={() => go(false)} className="min-h-11 rounded-full border border-line/20 px-6 text-sm font-bold text-ink hover:bg-line/5 disabled:opacity-60">
          Cancel
        </button>
      </div>
    </div>
  );
}
