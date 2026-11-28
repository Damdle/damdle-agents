/**
 * Profile pictures are only shown from this app's own files (a path such as
 * /demo/avatars/amara_okafor.webp). Anything else, including remote URLs, is ignored, so a
 * profile can't point the page at someone else's server. Uploads can extend this later.
 */
export function safeAvatarSrc(url: string | null | undefined): string | null {
  if (!url) return null;
  return /^\/(?!\.)[A-Za-z0-9._-]+(\/(?!\.)[A-Za-z0-9._-]+)*\.(webp|png|jpe?g)$/.test(url) ? url : null;
}
