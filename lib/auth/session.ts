import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { type AppLocale } from "@/i18n/routing";
import { isSupabaseConfigured } from "@/lib/env/public";
import { createClient } from "@/lib/supabase/server";

export interface CurrentUser {
  id: string;
  email: string;
}

/**
 * Returns the verified signed-in user, or null. Cached per request. This is the only
 * place that decides who the user is — never trust a user id sent by the client.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Without Supabase settings nobody can be signed in; pages show a "not configured" notice.
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const email = typeof data.claims.email === "string" ? data.claims.email : "";
  return { id: data.claims.sub, email };
});

export async function requireUser(locale: AppLocale, next?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    const query = next ? `?next=${encodeURIComponent(next)}` : "";
    redirect(`/${locale}/login${query}`);
  }
  return user;
}
