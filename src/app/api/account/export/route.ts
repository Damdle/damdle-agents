import { NextResponse } from "next/server";
import { EXPORT_TABLES, cleanRow, exportFilename } from "@/lib/account-export";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Download my data (section 30). Uses the builder's own session, so RLS scopes every query. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to download your data" }, { status: 401 });

  const data: Record<string, unknown> = {
    exported_at: new Date().toISOString(),
    account: { id: user.id, email: user.email, created_at: user.created_at, email_confirmed_at: user.email_confirmed_at },
  };
  for (const { key, table, filter } of EXPORT_TABLES) {
    const { data: rows, error } = await supabase.from(table).select("*").or(filter(user.id)).limit(10000);
    data[key] = error ? { error: "Could not export this section" } : (rows ?? []).map(cleanRow);
  }

  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFilename()}"`,
      "Cache-Control": "no-store",
    },
  });
}
