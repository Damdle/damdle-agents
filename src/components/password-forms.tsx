"use client";

import { useActionState } from "react";
import { Button } from "./button";
import { FormMessage } from "./form-ui";
import { requestPasswordReset, updatePassword } from "@/app/auth/actions";

const field =
  "mt-1.5 w-full rounded-xl border border-line/20 bg-surface px-4 py-3 text-sm outline-none focus:border-ink focus:ring-2 focus:ring-river/40";

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, {});
  return (
    <form action={action} className="space-y-4">
      <label className="block text-sm font-semibold text-ink">
        Email
        <input name="email" type="email" autoComplete="email" required className={field} />
      </label>
      <FormMessage error={state.error} message={state.message} />
      <Button type="submit" variant="secondary" disabled={pending} className="w-full">
        {pending ? "One moment…" : "Send reset link"}
      </Button>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, {});
  return (
    <form action={action} className="space-y-4">
      <label className="block text-sm font-semibold text-ink">
        New password
        <input name="password" type="password" autoComplete="new-password" minLength={10} required className={field} />
      </label>
      <label className="block text-sm font-semibold text-ink">
        Type it again
        <input name="confirm" type="password" autoComplete="new-password" minLength={10} required className={field} />
      </label>
      <FormMessage error={state.error} message={state.message} />
      <Button type="submit" variant="secondary" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}
