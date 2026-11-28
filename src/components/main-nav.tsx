"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { linkEnabled } from "@/lib/modules";
import { Icon } from "@/components/icons/icon";
import { NAV_ICONS } from "@/lib/icon-map";

type Item = { href: string; label: string; exact?: boolean; also?: string[] };

const items: Item[] = [
  { href: "/overseer", label: "Overseer" },
  { href: "/directory", label: "Directory" },
  { href: "/hangout", label: "Hangout" },
  { href: "/tasks", label: "Tasks" },
  { href: "/tools", label: "Tools" },
  { href: "/agents", label: "Agents", also: ["/chat", "/my-build/agents"] },
  { href: "/orgs", label: "Organisations" },
];

/** The top tabs, for wider screens (phones use the bottom bar). The row stays put: it never re-centres the current tab. */
export function MainNav() {
  const pathname = usePathname();
  const links = items.filter((l) => linkEnabled(l.href));
  return (
    <nav aria-label="Main" className="mx-auto flex max-w-6xl gap-0 overflow-x-auto px-4 [scrollbar-width:none] sm:px-6 [&::-webkit-scrollbar]:hidden">
      {links.map(({ href, label, exact, also = [] }) => {
        const matches = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
        const active = exact ? pathname === href : matches(href) || also.some(matches);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-3 text-sm font-semibold transition ${
              active ? "border-ink text-ink" : "border-transparent text-charcoal/70 hover:text-ink"
            }`}
          >
            {NAV_ICONS[href] && <Icon name={NAV_ICONS[href]} active={active} className="h-[18px] w-[18px] max-[1100px]:hidden" />}
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
