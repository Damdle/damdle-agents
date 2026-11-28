"use client";

import { useState } from "react";

/** A code or address block with a Copy button that works with a thumb. */
export function CopyBlock({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="mt-2 flex items-stretch gap-2">
      <pre tabIndex={0} aria-label={`${label}, scrollable`} className="min-w-0 flex-1 overflow-x-auto rounded-xl bg-sand/70 px-3 py-2.5 text-sm text-ink"><code>{text}</code></pre>
      <button
        type="button"
        aria-label={`Copy ${label}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setDone(true);
            setTimeout(() => setDone(false), 1800);
          } catch {
            /* clipboard blocked: the text is selectable */
          }
        }}
        className="min-h-11 shrink-0 rounded-xl border border-line/20 px-4 text-sm font-bold text-ink hover:bg-line/5"
      >
        {done ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
