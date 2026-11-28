import { ICONS, type IconName } from "./registry";

/**
 * Damdle's own icon set (design/icons, brief group I): 24px grid, 2px stroke, currentColor.
 * `active` is the filled state for the current item. Decorative unless given a `label`.
 */
export function Icon({
  name,
  active = false,
  label,
  className = "h-5 w-5",
}: {
  name: IconName;
  active?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      dangerouslySetInnerHTML={{ __html: ICONS[name][active ? "active" : "outline"] }}
    />
  );
}

export type { IconName };
