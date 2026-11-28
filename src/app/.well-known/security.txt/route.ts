import { siteUrl } from "@/lib/env";

export const dynamic = "force-static";

/** RFC 9116: where to send a vulnerability report. */
export function GET() {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim();
  const expires = new Date(Date.now() + 365 * 86_400_000).toISOString();
  const lines = [
    contact ? `Contact: mailto:${contact}` : null,
    `Expires: ${expires}`,
    "Preferred-Languages: en",
    `Canonical: ${siteUrl}/.well-known/security.txt`,
  ].filter(Boolean);
  return new Response(lines.join("\n") + "\n", { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
}
