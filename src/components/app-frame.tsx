import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { Logo } from "@/components/logo";
import { getBuilder } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";

/** Shell for every signed-in screen: auth gate, header and main navigation. */
export async function AppFrame({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto max-w-xl px-6 py-24">
        <Logo />
        <h1 className="mt-8 text-2xl font-extrabold text-ink">Connect Supabase to continue</h1>
        <p className="mt-3 text-charcoal/75">
          Copy <code>.env.example</code> to <code>.env.local</code> and add your Supabase URL and publishable key.
        </p>
        <Link href="/" className="mt-6 inline-block font-semibold text-ink underline">
          Back to the homepage
        </Link>
      </main>
    );
  }

  const { profile } = await getBuilder();

  return (
    <div className="min-h-screen bg-soft">
      <AppHeader />
      {profile?.suspended_at && (
        <div role="alert" className="bg-error-bg px-4 py-3 text-center text-sm text-error">
          Your account is suspended. You can still view your own data, but you can&rsquo;t connect, message or suggest
          listings. If you think this is a mistake, contact the Damdle team.
        </div>
      )}
      <main className="mx-auto max-w-6xl px-4 py-4 sm:px-6 sm:py-10">{children}</main>
    </div>
  );
}
