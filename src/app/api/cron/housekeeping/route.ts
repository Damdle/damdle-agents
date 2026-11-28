import { isCronAuthorised } from "@/lib/cron-auth";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Runs daily, triggered by Vercel Cron (see vercel.json): clears counters and logs that have passed their retention.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  if (!isCronAuthorised(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = createAdminClient();
  if (!supabase) return NextResponse.json({ skipped: "The Supabase secret key is not configured" });

  // Sign-in, sign-up and reset counters from past windows.
  await supabase.from("auth_attempts").delete().lt("window_start", new Date(Date.now() - 86_400_000).toISOString());
  // Per-minute API counters older than an hour are no use.
  await supabase.from("api_hits").delete().lt("minute", new Date(Date.now() - 3_600_000).toISOString());
  // Agent conversations and logs follow the retention schedule in the privacy policy.
  const purged = await Promise.resolve(supabase.rpc("purge_agent_data")).then((r) => r.data).catch(() => null);

  return NextResponse.json({ housekeeping: "done", purged });
}
