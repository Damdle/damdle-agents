import type { SupabaseClient } from "@supabase/supabase-js";

export type PersonName = { id: string; full_name: string | null; avatar_url: string | null };

/** Names and pictures for a few accounts, for example the admins of an organisation. Row level security decides what comes back. */
export async function loadNames(supabase: SupabaseClient, ids: string[]) {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map<string, PersonName>();
  const { data } = await supabase.from("profiles").select("id, full_name, avatar_url").in("id", unique).returns<PersonName[]>();
  return new Map((data ?? []).map((p) => [p.id, p]));
}
