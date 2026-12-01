"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { themeForStorage } from "@/lib/presentation/resolve";
import { themeSchema } from "@/lib/presentation/schema";
import { createClient } from "@/lib/supabase/server";

const uuid = z.uuid();
const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .transform((v) => v.normalize("NFC"));

/** Saves the studio's current look as a church theme (new, or overwriting `id`). */
export async function saveThemeAction(input: {
  id?: string | null;
  organizationId: string;
  name: string;
  theme: unknown;
}): Promise<{ ok: true; id: string } | { ok: false }> {
  const name = nameSchema.safeParse(input.name);
  const theme = themeSchema.safeParse(input.theme);
  if (!name.success || !theme.success || !uuid.safeParse(input.organizationId).success)
    return { ok: false };
  if (input.id && !uuid.safeParse(input.id).success) return { ok: false };
  if (!(await getCurrentUser())) return { ok: false };
  const supabase = await createClient();
  const settings = themeForStorage(theme.data);
  const { data, error } = input.id
    ? await supabase
        .from("themes")
        .update({ name: name.data, settings })
        .eq("id", input.id)
        .eq("organization_id", input.organizationId)
        .select("id")
        .maybeSingle()
    : await supabase
        .from("themes")
        .insert({ organization_id: input.organizationId, name: name.data, settings })
        .select("id")
        .single();
  return error || !data ? { ok: false } : { ok: true, id: data.id };
}

export async function deleteThemeAction(id: string): Promise<{ ok: boolean }> {
  if (!uuid.safeParse(id).success || !(await getCurrentUser())) return { ok: false };
  const supabase = await createClient();
  const { data } = await supabase.from("themes").delete().eq("id", id).select("id");
  return { ok: Boolean(data?.length) };
}

/** Church default theme (owners and admins; the database checks the role and the church). */
export async function setDefaultThemeAction(
  organizationId: string,
  themeId: string | null,
): Promise<{ ok: boolean }> {
  if (!uuid.safeParse(organizationId).success || (themeId && !uuid.safeParse(themeId).success))
    return { ok: false };
  if (!(await getCurrentUser())) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .update({ default_theme_id: themeId })
    .eq("id", organizationId)
    .select("id");
  if (!error && data?.length) revalidatePath("/", "layout");
  return { ok: !error && Boolean(data?.length) };
}
