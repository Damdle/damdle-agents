import type { Metadata } from "next";
import { Notice } from "@/components/notice";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";
import { signIn } from "@/app/auth/actions";

export const metadata: Metadata = { title: "Sign In" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <AuthShell title="Welcome back." subtitle="Sign in to oversee your agents.">
      {error && (
        <Notice tone="error" className="mb-4">
          We couldn&rsquo;t confirm that link. Please sign in again.
        </Notice>
      )}
      <AuthForm mode="login" action={signIn} next={next} />
    </AuthShell>
  );
}
