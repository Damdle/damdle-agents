import { createHash } from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";
import { agentJson, optionsResponse, readJson } from "@/lib/agents/api";
import { indexAndRemember } from "@/lib/agents/indexer-run";
import { allowAttempts, callerIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export function OPTIONS() {
  return optionsResponse();
}

const bodySchema = z.object({ url: z.string().trim().min(8).max(300) });

async function limited(): Promise<boolean> {
  const ip = await callerIp();
  return !(await allowAttempts([
    { action: "index-ip", who: ip, limit: 10, windowSeconds: 3600 },
    { action: "index-global", who: createHash("sha256").update("all").digest("hex"), limit: 300, windowSeconds: 3600 },
  ]));
}

/**
 * Ask Damdle to list a public agent. Send the address of a site or of its agent card
 * (https://example.com/.well-known/agent-card.json). Damdle reads the card only if the site's robots rules allow
 * DamdleBot and the card does not opt out, and labels the listing "discovered".
 */
export async function POST(request: NextRequest) {
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = bodySchema.safeParse(body.value);
  if (!parsed.success) return agentJson({ error: "Send {\"url\": \"https://…\"}" }, 400);
  if (await limited()) return agentJson({ error: "Too many requests. Try again later." }, 429, { "Retry-After": "3600" });

  const outcome = await indexAndRemember(parsed.data.url);
  switch (outcome.status) {
    case "indexed":
      return agentJson({ listed: true, handle: outcome.listing.handle, note: "Listed as discovered. Its operator can claim it or have it removed." }, 201);
    case "gone":
      return agentJson({ listed: false, reason: outcome.reason }, 422);
    case "skipped":
      return agentJson({ listed: false, reason: outcome.reason }, 422);
    default:
      return agentJson({ listed: false, reason: outcome.reason }, 502);
  }
}

/**
 * Ask for a listing to be removed. Damdle re-reads the source: the listing goes if the card is gone, the card opts out
 * (`"damdle": {"index": false}`) or robots.txt disallows DamdleBot. Control of the site is the proof.
 */
export async function DELETE(request: NextRequest) {
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = bodySchema.safeParse(body.value);
  if (!parsed.success) return agentJson({ error: "Send {\"url\": \"https://…\"}" }, 400);
  if (await limited()) return agentJson({ error: "Too many requests. Try again later." }, 429, { "Retry-After": "3600" });

  const outcome = await indexAndRemember(parsed.data.url);
  if (outcome.status === "gone") return agentJson({ removed: true, reason: outcome.reason });
  if (outcome.status === "indexed") {
    return agentJson(
      {
        removed: false,
        reason: "The card is still public and allows indexing. To be removed, delete the card, add \"damdle\": {\"index\": false} to it, or disallow DamdleBot in robots.txt, then ask again.",
      },
      409,
    );
  }
  return agentJson({ removed: false, reason: outcome.reason }, outcome.status === "failed" ? 502 : 422);
}
