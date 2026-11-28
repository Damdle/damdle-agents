"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/icons/icon";

const icons = { menu: "menu", account: "account" } as const;

/**
 * A small pop-over menu for narrow screens. Closes when a link or button inside it is
 * used, when Escape is pressed, or when the person taps outside it.
 */
export function MenuButton({
  label,
  icon = "menu",
  light = false,
  className = "",
  children,
}: {
  label: string;
  icon?: keyof typeof icons;
  light?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onPointer = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex h-11 w-11 items-center justify-center rounded-full transition ${
          light ? "text-white hover:bg-white/10" : "text-charcoal/80 hover:bg-line/5 hover:text-ink"
        }`}
      >
        <Icon name={open ? "close" : icons[icon]} className="h-6 w-6" />
      </button>
      <div
        id={id}
        hidden={!open}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a, button")) setOpen(false);
        }}
        className="absolute right-0 top-full z-40 mt-2 w-64 rounded-2xl border border-line/10 bg-surface p-2 shadow-lg"
      >
        {children}
      </div>
    </div>
  );
}

/** One row inside a MenuButton panel: full width and at least 44px tall. */
export const menuItem =
  "flex min-h-11 w-full items-center rounded-xl px-3 text-left text-base font-semibold text-charcoal/85 hover:bg-line/5 hover:text-ink";
