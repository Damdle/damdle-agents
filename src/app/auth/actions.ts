"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured, siteUrl } from "@/lib/env";
import { inviteValid } from "@/lib/invite";
import { homePath } from "@/lib/modules";
import { safeNext as safePath } from "@/lib/safe-next";
import { MIN_PASSWORD_LENGTH, isBreachedPassword } from "@/lib/password-policy";
import { allowAttempts, callerIp } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

const email = z.email("Enter a valid email address.");
// Signing in accepts any password already set; new passwords (sign-up, reset) must be longer.
const signInCredentials = z.object({ email, password: z.string().min(1, "Enter your password.") });
const newCredentials = z.object({ email, password: z.string().min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`) });
const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";
const BREACHED = "That password has appeared in a known data breach. Please choose a different one.";

export type AuthState = { error?: string; message?: string; confirmEmail?: string; next?: string };


export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return { error: "Supabase is not configured yet. See .env.example." };
  const parsed = signInCredentials.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const ip = await callerIp();
  if (!(await allowAttempts([
    { action: "signin-ip", who: ip, limit: 30, windowSeconds: 600 },
    { action: "signin-email", who: parsed.data.email, limit: 8, windowSeconds: 600 },
  ]))) return { error: TOO_MANY };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: error.message };
  redirect(safePath(String(formData.get("next") ?? "")));
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return { error: "Supabase is not configured yet. See .env.example." };
  const parsed = newCredentials.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await allowAttempts([{ action: "signup-ip", who: await callerIp(), limit: 10, windowSeconds: 3600 }]))) return { error: TOO_MANY };
  if (await isBreachedPassword(parsed.data.password)) return { error: BREACHED };

  if (!inviteValid(String(formData.get("invite") ?? ""))) {
    return { error: "That invite code isn't right. Check it and try again." };
  }
  const next = safePath(String(formData.get("next") ?? ""));
  const fullName = String(formData.get("full_name") ?? "").trim();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return { error: error.message };
  if (data.session) redirect(next);
  return { message: "Check your email to confirm your account.", confirmEmail: parsed.data.email, next };
}

/** Sends the confirmation email again. Same answer whether or not the address has an account. */
export async function resendConfirmation(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return { error: "Supabase is not configured yet. See .env.example." };
  const email = String(formData.get("email") ?? "").trim();
  const next = safePath(String(formData.get("next") ?? ""));
  if (!z.email().safeParse(email).success) return { error: "Enter a valid email address." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error?.status === 429) return { error: "Please wait a minute before asking for another email." };
  return { message: "Sent again. It can take a minute to arrive.", confirmEmail: email, next };
}

const emailOnly = z.object({ email: z.email("Enter a valid email address.") });
const newPassword = z
  .object({
    password: z.string().min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "The two passwords don't match.", path: ["confirm"] });

/** Sends a reset link. Always gives the same answer, so nobody can test which emails have accounts. */
export async function requestPasswordReset(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return { error: "Supabase is not configured yet. See .env.example." };
  const parsed = emailOnly.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await allowAttempts([
    { action: "reset-ip", who: await callerIp(), limit: 10, windowSeconds: 3600 },
    { action: "reset-email", who: parsed.data.email, limit: 3, windowSeconds: 3600 },
  ]))) return { error: TOO_MANY };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteUrl}/auth/callback?next=/reset-password`,
  });
  if (error?.status === 429) return { error: "Too many requests. Please wait a few minutes and try again." };
  return { message: "If there's an account for that address, a reset link is on its way. Check your inbox." };
}

export async function updatePassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return { error: "Supabase is not configured yet. See .env.example." };
  const parsed = newPassword.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  if (await isBreachedPassword(parsed.data.password)) return { error: BREACHED };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "That reset link has expired. Ask for a new one." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: error.message };
  redirect(`${homePath()}?saved=password`);
}

export async function signOut() {
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/");
}
