"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

import { type AppLocale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env/public";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom, type FormState } from "@/lib/validation/form-state";
import { localeSchema, profileSchema } from "@/lib/validation/profile";

async function setLocaleCookie(locale: AppLocale) {
  (await cookies()).set("NEXT_LOCALE", locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}

export async function updateProfileAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState & { locale?: AppLocale }> {
  const parsed = profileSchema.safeParse({
    displayName: formData.get("displayName"),
    preferredLocale: formData.get("preferredLocale"),
  });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "common.errors.generic" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      preferred_locale: parsed.data.preferredLocale,
    })
    .eq("id", user.id);
  if (error) return { status: "error", message: "common.errors.generic" };

  await setLocaleCookie(parsed.data.preferredLocale);
  revalidatePath("/", "layout");
  return {
    status: "success",
    message: "settings.profileSaved",
    locale: parsed.data.preferredLocale,
  };
}

/** Saves the language choice for signed-in users (guests only get the cookie). */
export async function setLocalePreferenceAction(locale: string): Promise<void> {
  const parsed = localeSchema.safeParse(locale);
  if (!parsed.success) return;
  await setLocaleCookie(parsed.data);
  if (!isSupabaseConfigured()) return;
  // Best effort: switching language must never fail because the profile couldn't be saved.
  try {
    const user = await getCurrentUser();
    if (!user) return;
    const supabase = await createClient();
    await supabase.from("profiles").update({ preferred_locale: parsed.data }).eq("id", user.id);
  } catch (error) {
    console.error("could not save language preference", error);
  }
}
