export function hostOf(url: string | null) {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * A site's logo, from Google's favicon service, keyed by its own domain, so nothing is stored on our side.
 * Returns 404 when a site has no icon, which the UI answers with a monogram.
 */
export function logoUrlFor(url: string | null, size = 128) {
  const host = hostOf(url);
  if (!host) return null;
  return `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=${size}&url=${encodeURIComponent(`https://${host}`)}`;
}
