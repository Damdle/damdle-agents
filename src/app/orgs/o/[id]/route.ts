import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/** /orgs/o/<id> → /orgs/<slug>, for places that only know an organisation's id. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return NextResponse.redirect(new URL("/orgs", request.url));
  const supabase = await createClient();
  const { data } = await supabase.from("organisations").select("slug").eq("id", id).maybeSingle();
  return NextResponse.redirect(new URL(data ? `/orgs/${data.slug}` : "/orgs", request.url));
}
