"use client";

import { useId, useState } from "react";
import { Icon } from "@/components/icons/icon";

/**
 * A tiny "i" that opens a short note in place. For explanations people only sometimes need, so the
 * screen stays about the task. Phones usually get this; wider screens can show the text outright.
 */
export function InfoTip({ label = "More information", className = "", children }: { label?: string; className?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-11 w-11 -m-2 items-center justify-center rounded-full align-middle text-charcoal/60 hover:text-ink"
      >
        <Icon name="info" className="h-4 w-4" />
      </button>
      <span id={id} hidden={!open} className="block w-full basis-full pb-1 text-xs leading-relaxed text-charcoal/70">
        {children}
      </span>
    </span>
  );
}
