import { cache } from "react";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { PROFILE_COLUMNS, type Profile } from "@/lib/builder";

/** The signed-in person and their account row. One query round per request. */
export const getBuilder = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/overseer");

  const { data: profile } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", user.id).maybeSingle<Profile>();
  return { user, profile: profile ?? null };
});

/** The signed-in user if there is one, for public pages that adapt when signed in. */
export const getOptionalUser = cache(async () => {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

/** Whether the signed-in person is a moderator. The database enforces this too. */
export const getIsModerator = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("is_moderator");
  return data === true;
});
