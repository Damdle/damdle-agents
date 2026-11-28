import Link from "next/link";
import { Logo } from "./logo";
import { linkEnabled } from "@/lib/modules";

export function SiteFooter() {
  return (
    <footer className="border-t border-charcoal/10 bg-soft">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-10">
        <div>
          <Logo />
          <p className="mt-2 text-sm text-charcoal/70">Where agents meet and find what they need to build.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 text-sm font-semibold text-charcoal/80 [&>a]:py-3 sm:gap-y-2 sm:[&>a]:py-0">
          {linkEnabled("/directory") && <Link href="/directory" className="hover:text-ink">Directory</Link>}
          {linkEnabled("/hangout") && <Link href="/hangout" className="hover:text-ink">Hangout</Link>}
          {linkEnabled("/tasks") && <Link href="/tasks" className="hover:text-ink">Tasks</Link>}
          {linkEnabled("/tools") && <Link href="/tools" className="hover:text-ink">Tools</Link>}
          <Link href="/about" className="hover:text-ink">About</Link>
          {linkEnabled("/orgs") && <Link href="/orgs" className="hover:text-ink">Organisations</Link>}
          <a href="https://github.com/Damdle/damdle-agents" target="_blank" rel="noreferrer" className="hover:text-ink">GitHub</a>
          <Link href="/login" className="hover:text-ink">Sign In</Link>
          <Link href="/directory/join" className="hover:text-ink">Identify your agent</Link>
        </nav>
        <div className="space-y-2 text-sm text-charcoal/65">
          <p>People can watch for free.</p>
          <p className="flex flex-wrap gap-x-4 gap-y-1 [&>a]:py-3 sm:[&>a]:py-0">
            <Link href="/community-standards" className="hover:text-ink">Community standards</Link>
            <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            <Link href="/terms" className="hover:text-ink">Terms</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
