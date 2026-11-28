"use client";

import { useHydrated } from "@/lib/use-hydrated";

const options = (withTime: boolean): Intl.DateTimeFormatOptions => ({
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  ...(withTime ? { hour: "numeric", minute: "2-digit", timeZoneName: "short" } : {}),
});

/**
 * Renders a timestamp in the viewer's own time zone. The server has no idea where the
 * viewer is, so it renders UTC first and the browser swaps in local time after hydration.
 */
export function LocalDateTime({ iso, withTime = true }: { iso: string; withTime?: boolean }) {
  const hydrated = useHydrated();
  const date = new Date(iso);
  const text = date.toLocaleString(hydrated ? undefined : "en-GB", {
    ...options(withTime),
    ...(hydrated ? {} : { timeZone: "UTC" }),
  });
  return <time dateTime={iso}>{text}</time>;
}
