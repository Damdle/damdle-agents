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

/**
 * The address whose icon stands for a tool. For one imported from the MCP Registry that is the domain its publisher
 * proved (the registry name, reversed): the server's own address is often a subdomain with no icon.
 */
export function toolIconSource(tool: { origin: string; source_url: string; endpoint: string }) {
  if (tool.origin !== "mcp_registry") return tool.endpoint;
  const namespace = tool.source_url.split("/v0/servers/")[1]?.split("/")[0];
  return namespace ? `https://${namespace.split(".").reverse().join(".")}` : tool.endpoint;
}
