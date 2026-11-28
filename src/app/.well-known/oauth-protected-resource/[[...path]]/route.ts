import { metadataCorsOptionsRequestHandler, protectedResourceHandler } from "mcp-handler";
import { siteUrl, supabaseEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Tells MCP clients (RFC 9728) that the Damdle MCP server at /api/mcp accepts tokens from Supabase Auth, which is
 * Damdle's OAuth server. Clients then discover sign-in, registration and token endpoints from there by themselves.
 */
export function GET(request: Request) {
  return protectedResourceHandler({ authServerUrls: [`${supabaseEnv.url}/auth/v1`], resourceUrl: `${siteUrl}/api/mcp` })(request);
}
export const OPTIONS = metadataCorsOptionsRequestHandler();
