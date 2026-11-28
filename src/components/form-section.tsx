"use client";

import { useId, useState } from "react";

/**
 * A group of form fields. On wide screens it is a plain headed section. On phones it folds to its heading, so a long
 * form is a short list of topics and people open one at a time. Fields stay in the page, so folded ones still submit.
 */
export function FormSection({ title, defaultOpen = false, className = "space-y-4", children }: { title: string; defaultOpen?: boolean; className?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <section className="space-y-2 sm:space-y-4">
      <h2 className="text-lg font-bold text-ink">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-11 w-full items-center justify-between text-left max-sm:rounded-xl max-sm:border max-sm:border-line/15 max-sm:bg-surface max-sm:px-4 sm:pointer-events-none sm:min-h-0"
        >
          {title}
          <svg aria-hidden viewBox="0 0 24 24" className={`h-5 w-5 transition-transform sm:hidden ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </h2>
      <div id={id} className={`${className} ${open ? "" : "max-sm:hidden"}`}>{children}</div>
    </section>
  );
}
