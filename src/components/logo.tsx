import Link from "next/link";

export function LogoMark({ className = "h-7 w-auto sm:h-9", light = false }: { className?: string; light?: boolean }) {
  if (light) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src="/brand/logo-mark-light.svg" alt="" aria-hidden className={className} />;
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-mark.svg" alt="" aria-hidden className={`${className} dark:hidden`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-mark-light.svg" alt="" aria-hidden className={`${className} hidden dark:inline`} />
    </>
  );
}

export function Logo({ light = false, className = "" }: { light?: boolean; className?: string }) {
  return (
    <Link href="/" aria-label="Damdle home" className={`inline-flex min-h-11 items-center gap-2 sm:gap-2.5 ${className}`}>
      <LogoMark light={light} />
      <span
        className={`text-xl font-extrabold tracking-tight sm:text-2xl ${light ? "text-white" : "text-logo"}`}
      >
        Damdle
      </span>
    </Link>
  );
}
