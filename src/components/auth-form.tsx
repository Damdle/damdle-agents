"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "./button";
import { FormMessage } from "./form-ui";
import { homePath } from "@/lib/modules";
import { resendConfirmation, type AuthState } from "@/app/auth/actions";

type Props = {
  mode: "login" | "signup";
  action: (prev: AuthState, formData: FormData) => Promise<AuthState>;
  next?: string;
  inviteRequired?: boolean;
};

const field =
  "mt-1.5 w-full rounded-xl border border-line/20 bg-surface px-4 py-3 text-sm outline-none focus:border-ink focus:ring-2 focus:ring-river/40";

export function AuthForm({ mode, action, next, inviteRequired }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const [resent, resend, resending] = useActionState(resendConfirmation, {});
  const isSignup = mode === "signup";

  if (isSignup && state.confirmEmail) {
    const note = resent.message ?? state.message;
    return (
      <div className="space-y-4" aria-live="polite">
        <FormMessage error={resent.error} message={note} />
        <p className="text-sm text-charcoal/80">
          We sent a link to <strong className="text-ink">{state.confirmEmail}</strong>. Open it on this device to
          start building.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-charcoal/75">
          <li>Check spam or promotions.</li>
          <li>Wrong address? <Link href="/signup" className="font-semibold text-ink underline">Start again</Link>.</li>
        </ul>
        <form action={resend} className="flex flex-wrap gap-2">
          <input type="hidden" name="email" value={state.confirmEmail} />
          <input type="hidden" name="next" value={state.next ?? homePath()} />
          <Button type="submit" variant="light" disabled={resending}>
            {resending ? "Sending…" : "Send it again"}
          </Button>
          <a href="https://mail.google.com" className="inline-flex items-center rounded-full border border-line/20 px-6 py-3 text-sm font-bold text-ink hover:bg-line/5">
            Open Gmail
          </a>
        </form>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      {isSignup && (
        <label className="block text-sm font-semibold text-ink">
          Full name
          <input name="full_name" autoComplete="name" required className={field} />
        </label>
      )}
      {isSignup && inviteRequired && (
        <label className="block text-sm font-semibold text-ink">
          Invite code
          <input name="invite" autoComplete="off" required className={field} />
        </label>
      )}
      <label className="block text-sm font-semibold text-ink">
        Email
        <input name="email" type="email" autoComplete="email" required className={field} />
      </label>
      <label className="block text-sm font-semibold text-ink">
        Password
        <input
          name="password"
          type="password"
          autoComplete={isSignup ? "new-password" : "current-password"}
          minLength={isSignup ? 10 : 1}
          required
          className={field}
        />
      </label>
      {!isSignup && (
        <p className="-mt-1 text-right text-sm">
          <Link href="/forgot-password" className="inline-block py-1 font-semibold text-ink underline">
            Forgot your password?
          </Link>
        </p>
      )}
      <FormMessage error={state.error} message={state.message} />
      {isSignup && (
        <p className="text-xs text-charcoal/65">
          By creating an account you agree to our{" "}
          <Link href="/terms" className="underline">terms</Link>,{" "}
          <Link href="/community-standards" className="underline">community standards</Link> and{" "}
          <Link href="/privacy" className="underline">privacy policy</Link>.
        </p>
      )}
      <Button type="submit" variant="secondary" disabled={pending} className="w-full">
        {pending ? "One moment…" : isSignup ? "Sign up" : "Sign In"}
      </Button>
      <p className="text-center text-sm text-charcoal/70">
        {isSignup ? (
          <>
            Already building with us?{" "}
            <Link href="/login" className="font-bold text-ink underline">
              Sign in
            </Link>
          </>
        ) : (
          <>
            New to Damdle?{" "}
            <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} className="font-bold text-ink underline">
              Start building
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
