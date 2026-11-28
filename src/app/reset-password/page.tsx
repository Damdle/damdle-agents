import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { ResetPasswordForm } from "@/components/password-forms";
import { getOptionalUser } from "@/lib/data";

export const metadata: Metadata = { title: "Choose a new password" };

/** Reached from the reset email, which signs the builder in first (see /auth/confirm). */
export default async function ResetPasswordPage() {
  const user = await getOptionalUser();
  if (!user) redirect("/forgot-password");
  return (
    <AuthShell title="Choose a new password." subtitle="Use at least 10 characters. You'll stay signed in on this device.">
      <ResetPasswordForm />
    </AuthShell>
  );
}
