/** Published listings not checked for this many days are queued for a re-check. */
export const STALE_DAYS = 180;

export function staleCutoff(now: Date = new Date(), days = STALE_DAYS) {
  return new Date(now.getTime() - days * 86_400_000).toISOString();
}
