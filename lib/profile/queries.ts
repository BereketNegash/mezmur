import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

export interface Profile {
  id: string;
  displayName: string;
  preferredLocale: string;
}

export const getMyProfile = cache(async (userId: string): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, preferred_locale")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data
    ? { id: data.id, displayName: data.display_name, preferredLocale: data.preferred_locale }
    : null;
});
