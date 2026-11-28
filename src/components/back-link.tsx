import Link from "next/link";
import { Icon } from "@/components/icons/icon";

/** The way back on a detail page. 44px tall, because installed Damdle has no browser back button. */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-ink hover:underline">
      <Icon name="back" className="h-4 w-4" />
      {children}
    </Link>
  );
}
