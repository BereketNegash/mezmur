"use server";

import { randomBytes } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom } from "@/lib/validation/form-state";
import { songSchema, toSavePayload } from "@/lib/validation/song";

export type SaveSongResult =
  | { ok: true; id: string; updatedAt: string }
  | { ok: false; error: "invalid" | "notAllowed" | "failed"; fieldErrors?: Record<string, string> };

/** Autosave target for the song editor. Validated here again; RLS decides who may write. */
export async function saveSongAction(input: unknown): Promise<SaveSongResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "notAllowed" };
  const parsed = songSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: "invalid", fieldErrors: fieldErrorsFrom(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_song", { p_song: toSavePayload(parsed.data) });
  if (error) {
    if (error.code === "42501") return { ok: false, error: "notAllowed" };
    console.error("save_song failed", error.code, error.message);
    return { ok: false, error: "failed" };
  }
  const result = data as { id: string; updated_at: string };
  revalidatePath(`/[locale]/songs/${result.id}`, "page");
  return { ok: true, id: result.id, updatedAt: result.updated_at };
}

const uuid = z.uuid();

export async function deleteSongAction(songId: string): Promise<{ ok: boolean }> {
  if (!uuid.safeParse(songId).success || !(await getCurrentUser())) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_song", { p_song_id: songId });
  if (!error) revalidatePath("/[locale]/library", "page");
  return { ok: !error };
}

export async function setFavoriteAction(
  songId: string,
  favorite: boolean,
): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!uuid.safeParse(songId).success || !user) return { ok: false };
  const supabase = await createClient();
  const { error } = favorite
    ? await supabase
        .from("favorites")
        .upsert({ song_id: songId }, { onConflict: "user_id,song_id", ignoreDuplicates: true })
    : await supabase.from("favorites").delete().eq("song_id", songId).eq("user_id", user.id);
  return { ok: !error };
}

export async function touchRecentSongAction(songId: string): Promise<void> {
  if (!uuid.safeParse(songId).success || !(await getCurrentUser())) return;
  const supabase = await createClient();
  await supabase.rpc("touch_recent_song", { p_song_id: songId });
}

export interface SimilarSong {
  id: string;
  titleAm: string;
  firstLine: string;
}

export async function findSimilarSongsAction(
  organizationId: string,
  title: string,
  firstLine: string,
  excludeId: string | null,
): Promise<SimilarSong[]> {
  if (!uuid.safeParse(organizationId).success || !(await getCurrentUser())) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("find_similar_songs", {
    p_organization_id: organizationId,
    p_title: title.slice(0, 200),
    p_first_line: firstLine.slice(0, 300),
    p_exclude_id: excludeId ?? undefined,
  });
  return (data ?? []).map((s) => ({ id: s.id, titleAm: s.title_am, firstLine: s.first_line }));
}

// Catalogue quick-create (from the editor's comboboxes) ------------------------------------------

const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .transform((v) => v.normalize("NFC"));

type Created = { value: string; label: string; keywords: string[] } | null;

function slugFor(name: string): string {
  const ascii = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${ascii || "c"}-${randomBytes(3).toString("hex")}`;
}

export async function createArtistAction(organizationId: string, name: string): Promise<Created> {
  const parsed = nameSchema.safeParse(name);
  if (!uuid.safeParse(organizationId).success || !parsed.success || !(await getCurrentUser()))
    return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("artists")
    .insert({ organization_id: organizationId, name_am: parsed.data })
    .select("id, name_am")
    .single();
  return error ? null : { value: data.id, label: data.name_am, keywords: [] };
}

export async function createAlbumAction(organizationId: string, title: string): Promise<Created> {
  const parsed = nameSchema.safeParse(title);
  if (!uuid.safeParse(organizationId).success || !parsed.success || !(await getCurrentUser()))
    return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("albums")
    .insert({ organization_id: organizationId, title_am: parsed.data })
    .select("id, title_am")
    .single();
  return error ? null : { value: data.id, label: data.title_am, keywords: [] };
}

export async function createCategoryAction(organizationId: string, name: string): Promise<Created> {
  const parsed = nameSchema.safeParse(name);
  if (!uuid.safeParse(organizationId).success || !parsed.success || !(await getCurrentUser()))
    return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories")
    .insert({
      organization_id: organizationId,
      name_am: parsed.data.slice(0, 80),
      slug: slugFor(parsed.data),
    })
    .select("id, name_am")
    .single();
  return error ? null : { value: data.id, label: data.name_am, keywords: [] };
}
