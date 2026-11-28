"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/icons/icon";
import { linkEnabled } from "@/lib/modules";

type Item = { href: string; label: string; icon: IconName; exact?: boolean; also?: string[] };

// The four places people use most sit under the thumb; everything else is one tap away in More.
const MAIN: Item[] = [
  { href: "/overseer", label: "Overseer", icon: "nav-moderation" },
  { href: "/directory", label: "Directory", icon: "nav-discover" },
  { href: "/hangout", label: "Hangout", icon: "nav-the-yard" },
  { href: "/agents", label: "Agents", icon: "role-startup-professional", also: ["/chat", "/my-build/agents"] },
];
const MORE: Item[] = [
  { href: "/tasks", label: "Tasks", icon: "nav-opportunities" },
  { href: "/tools", label: "Tools", icon: "nav-toolbox" },
  { href: "/orgs", label: "Organisations", icon: "nav-connections" },
];

const matches = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);
const isActive = (pathname: string, i: Item) =>
  i.exact ? pathname === i.href : matches(pathname, i.href) || (i.also ?? []).some((b) => matches(pathname, b));

/** Bottom navigation for phones (below md). The top tab bar takes over on wider screens. */
export function MobileTabBar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const more = MORE.filter((i) => linkEnabled(i.href));
  const moreActive = more.some((i) => isActive(pathname, i));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const tab = "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold";
  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 bg-charcoal/30 md:hidden" onClick={() => setOpen(false)} aria-hidden />
      )}
      <nav
        id="mobile-tab-bar"
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-line/10 bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {open && (
          <ul id="more-menu" className="grid grid-cols-3 gap-2 border-b border-line/10 p-3">
            {more.map((i) => {
              const active = isActive(pathname, i);
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl px-1 text-center text-xs font-semibold ${
                      active ? "bg-lime-wash text-ink" : "text-charcoal/80 hover:bg-line/5"
                    }`}
                  >
                    <Icon name={i.icon} active={active} className="h-6 w-6" />
                    {i.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <ul className="flex">
          {MAIN.filter((i) => linkEnabled(i.href)).map((i) => {
            const active = isActive(pathname, i);
            return (
              <li key={i.href} className="flex flex-1">
                <Link href={i.href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined} className={`${tab} ${active ? "text-ink" : "text-charcoal/65"}`}>
                  <Icon name={i.icon} active={active} className="h-6 w-6" />
                  {i.label}
                </Link>
              </li>
            );
          })}
          <li className="flex flex-1">
            <button
              type="button"
              aria-expanded={open}
              aria-controls="more-menu"
              onClick={() => setOpen((o) => !o)}
              className={`${tab} ${open || moreActive ? "text-ink" : "text-charcoal/65"}`}
            >
              <Icon name={open ? "close" : "menu"} active={moreActive} className="h-6 w-6" />
              More
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}
