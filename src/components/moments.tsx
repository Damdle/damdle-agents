import { Mascot } from "./mascot";
import { Sprig } from "./world/patterns";

/** Connection motion (master doc 24): two pieces slide together and lock. */
export function Interlock({ className = "h-10 w-auto" }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 40" aria-hidden className={className}>
      <g className="animate-interlock-left">
        <path d="M4 8 H30 V15 a5 5 0 0 1 0 10 V32 H4 Z" fill="#C98B45" />
        <circle cx="12" cy="20" r="3.5" fill="#F0D9A8" />
      </g>
      <g className="animate-interlock-right">
        <path d="M68 8 H34 V15 a5 5 0 0 0 0 10 V32 H68 Z" fill="#2F7F57" />
        <circle cx="60" cy="20" r="3.5" fill="#B8E36B" />
      </g>
    </svg>
  );
}

/**
 * A mascot moment for success and first-use guidance (master doc 19): the builder beside a
 * short line. Celebrating for success, gathering or building for first use, thinking for advice.
 * Used sparingly, at moments that matter.
 */
export function MascotMoment({
  title,
  children,
  pose = "celebrating",
  tone = "lime",
}: {
  title: string;
  children?: React.ReactNode;
  pose?: "celebrating" | "thinking" | "gathering" | "building";
  tone?: "lime" | "sand";
}) {
  return (
    <div className={`animate-settle relative flex items-center gap-4 overflow-hidden rounded-2xl px-5 py-4 ${tone === "lime" ? "bg-lime-wash" : "bg-sand/70"}`}>
      <Sprig className="absolute -bottom-6 -right-6 h-28 w-28 opacity-70" />
      <Mascot pose={pose} sizes="80px" className="h-16 w-auto shrink-0 sm:h-20" />
      <div className="relative min-w-0 text-sm">
        <p className="font-bold text-ink">{title}</p>
        {children && <div className="mt-0.5 text-charcoal/75">{children}</div>}
      </div>
    </div>
  );
}
