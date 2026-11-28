import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkSchema } from "@/lib/schema-ready";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

/**
 * Readiness for uptime monitors and deploy checks: is the database as new as this code expects? 503 with no detail for
 * strangers; the missing pieces go to the server log, where the person deploying can read them.
 */
export async function GET() {
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ status: "ok", schema: "unchecked" }, { headers });
  try {
    const report = await checkSchema(admin);
    if (report.ready) return NextResponse.json({ status: "ok", schema: "current" }, { headers });
    console.error(`[health/ready] database is behind this build. Missing: ${report.missing.join(", ")}. Apply: ${report.migrations.join(", ")}`);
    return NextResponse.json({ status: "behind" }, { status: 503, headers });
  } catch {
    return NextResponse.json({ status: "unknown" }, { status: 503, headers });
  }
}
