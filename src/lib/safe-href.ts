/** Only http(s) addresses are ever linked. Anything else (javascript:, data:, …) becomes a dead link. */
export function safeHref(url: string | null | undefined): string {
  const value = (url ?? "").trim();
  return /^https?:\/\/[^\s]+$/i.test(value) ? value : "#";
}
