"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { isAppLocale, routing, type AppLocale } from "@/i18n/routing";
import { isSupabaseConfigured } from "@/lib/env/public";
import { clientIp } from "@/lib/http/request";
import { safeRedirectPath } from "@/lib/http/safe-redirect";
import { checkRateLimits } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import {
  emailOnlySchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/validation/auth";
import { fieldErrorsFrom, type FormState } from "@/lib/validation/form-state";

import { authErrorKey } from "./errors";

const RATE_LIMITED: FormState = { status: "error", message: "common.errors.rateLimited" };
const NOT_CONFIGURED: FormState = { status: "error", message: "common.errors.notConfigured" };

function localeFrom(formData: FormData): AppLocale {
  const value = formData.get("locale");
  return isAppLocale(value) ? value : routing.defaultLocale;
}

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

async function rememberLocale(locale: AppLocale): Promise<void> {
  const store = await cookies();
  store.set("NEXT_LOCALE", locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}

export async function signUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const locale = localeFrom(formData);
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const parsed = signUpSchema.safeParse({
    displayName: formData.get("displayName"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  const ip = await clientIp();
  const ok = await checkRateLimits([
    { policy: "signUpPerIp", subject: ip },
    { policy: "emailPerAddress", subject: parsed.data.email },
  ]);
  if (!ok) return RATE_LIMITED;

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.displayName, locale },
      emailRedirectTo: `${siteUrl()}/auth/confirm?next=${encodeURIComponent(`/${locale}/dashboard`)}`,
    },
  });
  if (error) return { status: "error", message: authErrorKey(error.code) };

  // Supabase doesn't reveal whether the email was already registered (no enumeration),
  // so every successful call goes to the same "check your email" page.
  redirect(`/${locale}/verify?email=${encodeURIComponent(parsed.data.email)}`);
}

export async function signInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const locale = localeFrom(formData);
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  const ip = await clientIp();
  const ok = await checkRateLimits([
    { policy: "signInPerIp", subject: ip },
    { policy: "signInPerEmail", subject: parsed.data.email },
  ]);
  if (!ok) return RATE_LIMITED;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { status: "error", message: authErrorKey(error?.code) };

  const { data: profile } = await supabase
    .from("profiles")
    .select("preferred_locale")
    .eq("id", data.user.id)
    .maybeSingle();
  const preferred = isAppLocale(profile?.preferred_locale) ? profile.preferred_locale : locale;
  await rememberLocale(preferred);

  redirect(safeRedirectPath(formData.get("next"), `/${preferred}/dashboard`));
}

export async function signOutAction(formData: FormData): Promise<void> {
  const locale = localeFrom(formData);
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect(`/${locale}/login?notice=signedOut`);
}

export async function resendVerificationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const locale = localeFrom(formData);
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const parsed = emailOnlySchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  const ok = await checkRateLimits([
    { policy: "emailPerIp", subject: await clientIp() },
    { policy: "emailPerAddress", subject: parsed.data.email },
  ]);
  if (!ok) return RATE_LIMITED;

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: {
      emailRedirectTo: `${siteUrl()}/auth/confirm?next=${encodeURIComponent(`/${locale}/dashboard`)}`,
    },
  });
  if (error && error.code !== "user_not_found") {
    return { status: "error", message: authErrorKey(error.code) };
  }
  return { status: "success", message: "auth.verify.resent" };
}

export async function forgotPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const locale = localeFrom(formData);
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const parsed = emailOnlySchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  const ok = await checkRateLimits([
    { policy: "emailPerIp", subject: await clientIp() },
    { policy: "emailPerAddress", subject: parsed.data.email },
  ]);
  if (!ok) return RATE_LIMITED;

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteUrl()}/auth/confirm?next=${encodeURIComponent(`/${locale}/reset-password`)}`,
  });
  // Same response whether or not the account exists (no enumeration).
  if (error && error.code !== "user_not_found") {
    return { status: "error", message: authErrorKey(error.code) };
  }
  return { status: "success", message: "auth.forgot.sent" };
}

export async function updatePasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const locale = localeFrom(formData);
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { status: "error", message: "auth.reset.noSession" };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { status: "error", message: authErrorKey(error.code) };

  redirect(`/${locale}/dashboard?notice=passwordUpdated`);
}
