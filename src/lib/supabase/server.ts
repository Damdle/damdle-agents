import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseEnv } from "@/lib/env";
import { hardenCookie } from "./cookie-options";

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    supabaseEnv.url!,
    supabaseEnv.publishableKey!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, hardenCookie(options)));
          } catch {
            // Called from a Server Component; the proxy refreshes the session instead.
          }
        },
      },
    },
  );
}
