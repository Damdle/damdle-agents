import { Icon, type IconName } from "./icons/icon";
import { Mascot, type MascotPose } from "./mascot";

/**
 * Empty states carry one of the brand's mascot moments (master doc 19, 23): the builder beside a
 * short encouraging line and a next step. Thinking by default; gathering where there is nothing
 * collected yet; helping where the next step is reaching out to someone.
 *
 * The builder must not appear on every screen (sections 19 and 20), so utility screens pass an
 * `icon` instead: the area's Damdle icon in a tile, and no mascot.
 */
export function EmptyState({
  children,
  compact = false,
  pose = "thinking",
  icon,
}: {
  children: React.ReactNode;
  compact?: boolean;
  pose?: Extract<MascotPose, "thinking" | "gathering" | "helping">;
  icon?: IconName;
}) {
  return (
    <div
      className={`flex items-center gap-4 rounded-[var(--radius-card)] border border-dashed border-line/20 bg-surface text-left ${
        compact ? "p-4 sm:p-5" : "p-4 sm:p-8"
      }`}
    >
      {icon ? (
        <span className={`inline-flex shrink-0 items-center justify-center rounded-2xl bg-lime-wash text-ink ${compact ? "h-12 w-12" : "h-12 w-12 sm:h-16 sm:w-16"}`}>
          <Icon name={icon} className={compact ? "h-6 w-6" : "h-6 w-6 sm:h-8 sm:w-8"} />
        </span>
      ) : (
        <Mascot pose={compact ? "head" : pose} sizes="112px" className={`h-auto shrink-0 ${compact ? "w-14" : "w-16 sm:w-28"}`} />
      )}
      <div className="min-w-0 flex-1 space-y-2 text-sm text-charcoal/70 [&>p:first-child]:text-lg [&>p:first-child]:font-bold [&>p:first-child]:text-ink">
        {children}
      </div>
    </div>
  );
}
