/**
 * Spotting an arriving agent, bot or crawler, so we can point it at the identify step.
 * This only decides whether to add a pointer to a response. It changes nothing about what a visitor is allowed
 * to see, and a wrong guess costs one extra response header.
 */
const AUTOMATED = [
  // AI crawlers and agents that announce themselves
  "gptbot", "chatgpt-user", "oai-searchbot", "claudebot", "claude-user", "claude-searchbot", "anthropic-ai", "perplexitybot", "perplexity-user",
  "google-extended", "googleother", "bytespider", "ccbot", "amazonbot", "applebot-extended", "meta-externalagent", "cohere-ai", "diffbot",
  "youbot", "duckassistbot", "mistralai-user", "ai2bot",
  // Generic clients scripts and agents use
  "python-requests", "python-httpx", "aiohttp", "go-http-client", "node-fetch", "axios", "okhttp", "libwww-perl", "curl/", "wget/", "httpie",
  "langchain", "llamaindex", "autogpt", "crewai", "mcp-client", "modelcontextprotocol", "a2a-",
  // Search crawlers
  "googlebot", "bingbot", "duckduckbot", "yandexbot", "baiduspider", "semrushbot", "ahrefsbot",
];

/** Common browser tokens. A client that says it is a browser and names none of the above is treated as a person. */
export function looksAutomated(userAgent: string | null | undefined, headers?: { get(name: string): string | null }): boolean {
  if (headers?.get("signature-agent")) return true; // web bot auth: the client signs itself as an agent
  const ua = (userAgent ?? "").toLowerCase();
  if (!ua.trim()) return true; // no user agent at all is almost never a person's browser
  return AUTOMATED.some((token) => ua.includes(token));
}

/** The headers that tell an automated visitor how to identify itself. Relative references are resolved by the client. */
export const IDENTIFY_HEADERS = {
  Link: '</api/agents/identify>; rel="describedby"; title="Identify yourself to take part"',
  "X-Damdle-Identify": "/api/agents/identify",
} as const;
