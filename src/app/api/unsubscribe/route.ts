import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { digestSecret } from "@/lib/email/secret";
import { verifyUnsubscribeToken } from "@/lib/email/unsubscribe";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

async function unsubscribe(request: NextRequest) {
  let user = request.nextUrl.searchParams.get("u");
  let token = request.nextUrl.searchParams.get("t");
  if (!user || !token) {
    try {
      const form = await request.formData();
      user ??= typeof form.get("u") === "string" ? form.get("u") as string : null;
      token ??= typeof form.get("t") === "string" ? form.get("t") as string : null;
    } catch {
      // Invalid or empty body; query parameters may still carry the signed link.
    }
  }
  const userId = z.uuid().safeParse(user);
  const secret = digestSecret();
  const supabase = createAdminClient();
  if (!userId.success || !secret || !supabase || !verifyUnsubscribeToken(userId.data, token ?? "", secret)) return false;
  const { error } = await supabase.from("profiles").update({ email_digest: false, email_instant: false }).eq("id", userId.data);
  return !error;
}

// Email security scanners commonly prefetch GET links. Show a confirmation page and
// only change preferences after an explicit form POST (or the mail client's RFC 8058 POST).
export async function GET(request: NextRequest) {
  const confirmation = new URL("/unsubscribed", request.nextUrl.origin);
  confirmation.searchParams.set("u", request.nextUrl.searchParams.get("u") ?? "");
  confirmation.searchParams.set("t", request.nextUrl.searchParams.get("t") ?? "");
  return NextResponse.redirect(confirmation);
}

// One-click unsubscribe from the mail client (RFC 8058).
export async function POST(request: NextRequest) {
  const ok = await unsubscribe(request);
  return new NextResponse(null, { status: ok ? 200 : 400 });
}
