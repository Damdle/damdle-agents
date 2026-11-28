"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons/icon";

/**
 * A GET filter form that folds away on phones, so results are on the first screen.
 * Desktop always shows the form. On phones a "Filters" button shows how many are in use, with the
 * result count (`summary`) on the same row.
 */
export function FilterPanel({ className = "", summary, children }: { className?: string; summary?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const fields = [...form.elements].filter(
      (el): el is HTMLInputElement | HTMLSelectElement =>
        (el instanceof HTMLInputElement && el.type !== "hidden" && el.type !== "submit") || el instanceof HTMLSelectElement,
    );
    setActive(fields.filter((el) => el.value.trim() !== "").length);
  }, []);

  return (
    <div>
      <div className="flex items-center gap-3 md:block">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line/20 bg-surface px-5 text-sm font-bold text-ink md:hidden"
      >
        <Icon name="filters" active={active > 0} className="h-4 w-4" />
        {open ? "Hide filters" : "Filters"}
        {active > 0 && (
          <span className="rounded-full bg-forest px-2 py-0.5 text-xs text-white">
            {active}
            <span className="sr-only"> in use</span>
          </span>
        )}
      </button>
      {summary && <span className="text-sm font-semibold text-charcoal/70 md:hidden">{summary}</span>}
      </div>
      <form ref={formRef} method="get" className={`${className} ${open ? "mt-3" : "hidden"} md:mt-0 md:block lg:flex lg:items-end lg:gap-3 lg:[&>div:first-of-type]:min-w-0 lg:[&>div:first-of-type]:flex-1 lg:[&>div:last-child:not(:first-of-type)]:mt-0 lg:[&>button]:mt-0 lg:[&>label]:mt-0 lg:[&>label]:pb-2`}>
        {children}
        {summary && <span className="hidden whitespace-nowrap pb-2 text-sm font-semibold text-charcoal/70 lg:block">{summary}</span>}
      </form>
    </div>
  );
}
