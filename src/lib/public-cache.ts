import "server-only";
import { createClient } from "@supabase/supabase-js";
import { revalidateTag, unstable_cache } from "next/cache";
import { supabaseEnv } from "@/lib/env";

/** Tags for cached public data. Moderation and listing changes revalidate them. */
export const CACHE_TAGS = { organisations: "public:organisations" } as const;
export type CacheTag = (typeof CACHE_TAGS)[keyof typeof CACHE_TAGS];

/**
 * A client with no cookies and no user, so what it reads is the same for everyone and safe to share
 * across visitors. Row level security still applies: it can only see rows that are public.
 */
export function createPublicClient() {
  return createClient(supabaseEnv.url!, supabaseEnv.publishableKey!, { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * Cache a read of public data for `seconds`, keyed by `key`, and drop it early when its tag is revalidated.
 * `read` must not depend on who is asking. A thrown error is never cached.
 */
export function cachePublic<T>(key: string[], tags: CacheTag[], read: () => Promise<T>, seconds = 60): () => Promise<T> {
  return unstable_cache(read, key, { revalidate: seconds, tags });
}

export function dropPublicCache(...tags: CacheTag[]) {
  for (const tag of tags) revalidateTag(tag, "max");
}
