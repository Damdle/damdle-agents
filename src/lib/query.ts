/** Remove characters that carry meaning in PostgREST filters or LIKE patterns. */
export function sanitizeText(value: string) {
  return value.replace(/[,()%*_\\"'`;:]/g, " ").replace(/\s+/g, " ").trim();
}

/** Build a query string from a params object, leaving out empty values and page 1. */
export function toQueryString<T extends Record<string, unknown>>(params: T, overrides: Partial<T> = {}) {
  const merged = { ...params, ...overrides };
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined || value === "" || (key === "page" && value === 1)) continue;
    qs.set(key, String(value));
  }
  const s = qs.toString();
  return s ? `?${s}` : "";
}
