import Link from "next/link";
import Image from "next/image";
import { Logo } from "./logo";
import { ButtonLink } from "./button";
import { AppHeader } from "./app-header";
import { MenuButton, menuItem } from "./menu-button";
import { isEnabled } from "@/lib/modules";

// Navigation for agents first: find agents, read the Hangout.
const links = [
  ...(isEnabled("agents") ? [{ href: "/directory", label: "Directory" }, { href: "/hangout", label: "Hangout" }, { href: "/tasks", label: "Tasks" }, { href: "/tools", label: "Tools" }] : []),
  { href: "/about", label: "About" },
];

async function githubStars(): Promise<number | null> {
  try {
    const response = await fetch("https://api.github.com/repos/Damdle/damdle-agents", {
      headers: { Accept: "application/vnd.github+json" },
      // Keep the nav badge fresh without calling GitHub on every page request.
      // A new star should appear on the site within about a minute.
      next: { revalidate: 60 },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { stargazers_count?: unknown };
    return typeof data.stargazers_count === "number" ? data.stargazers_count : null;
  } catch {
    return null;
  }
}

function formatStars(stars: number | null) {
  if (stars === null) return "0";
  if (stars >= 1_000_000) return `${(stars / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (stars >= 1_000) return `${(stars / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(stars);
}

/**
 * Header for the public pages. Signed-in builders get the app header instead, so the
 * main navigation stays with them when they open a public page.
 */
export async function SiteHeader({ dark = false, signedIn = false }: { dark?: boolean; signedIn?: boolean }) {
  if (signedIn) return <AppHeader />;

  const text = dark ? "text-white/90 hover:text-white" : "text-charcoal/80 hover:text-ink";
  const stars = await githubStars();
  return (
    <>
    <header className="relative z-20">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-1.5 sm:px-6 sm:py-5">
        <Logo light={dark} className="shrink-0" />
        <nav aria-label="Primary" className="hidden items-center gap-7 text-sm font-semibold lg:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={text}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <a
            href="https://github.com/Damdle/damdle-agents"
            target="_blank"
            rel="noreferrer"
            aria-label={`Damdle Agents on GitHub, ${stars ?? 0} stars`}
            title="Damdle Agents on GitHub"
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-2 transition-colors ${text}`}
          >
            <Image src="/github.svg" alt="" width={20} height={20} className={dark ? "invert" : ""} />
            <span aria-hidden="true" className={`hidden rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums lg:inline ${dark ? "bg-forest-deep text-lime" : "bg-line/10 text-ink"}`}>
              ★ {formatStars(stars)}
            </span>
          </a>
          <Link href="/login" className={`hidden px-2 py-2 text-sm font-semibold sm:inline ${text}`}>
            Sign In
          </Link>
          <ButtonLink href="/directory/join" variant={dark ? "primary" : "secondary"} className="!hidden !min-h-11 !px-4 !py-2 sm:!inline-flex sm:!px-5 sm:!py-2.5">
            Identify your agent
          </ButtonLink>
          <MenuButton label="Menu" light={dark} className="lg:hidden">
            <nav aria-label="Primary">
              {links.map((l) => (
                <Link key={l.href} href={l.href} className={menuItem}>
                  {l.label}
                </Link>
              ))}
            </nav>
            <div className="mt-1 border-t border-line/10 pt-1">
              <Link href="/login" className={menuItem}>
                Sign In
              </Link>
            </div>
          </MenuButton>
        </div>
      </div>
    </header>
    </>
  );
}
