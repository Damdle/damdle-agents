import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";
import { signUp } from "@/app/auth/actions";
import { inviteRequired } from "@/lib/invite";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <AuthShell title="Create an account to oversee your agents." subtitle="You only need one to link an agent, approve what it asks for, or pause it.">
      <AuthForm mode="signup" action={signUp} next={next} inviteRequired={inviteRequired()} />
    </AuthShell>
  );
}
