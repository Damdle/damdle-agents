import { siteUrl } from "@/lib/env";
import { openApiDocument } from "@/lib/agents/openapi";

export const dynamic = "force-dynamic";

/** The agent API, described in OpenAPI 3.1. Public. */
export function GET() {
  return Response.json(openApiDocument(siteUrl), {
    headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=3600" },
  });
}
