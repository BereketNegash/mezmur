"use server";

import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { clientIp } from "@/lib/http/request";
import { checkRateLimits } from "@/lib/rate-limit";
import type { SlideSection } from "@/lib/slides/engine";
import { createClient } from "@/lib/supabase/server";

export interface StudioSearchResult {
  id: string;
  title: string;
  titleEn: string | null;
  line: string;
  isPublic: boolean;
}

export interface PresentationSong {
  id: string;
  title: string;
  titleEn: string | null;
  lang: "am" | "en";
  sections: SlideSection[];
  arrangement: string[];
}

const uuid = z.uuid();

/** Guests (no account) may search and present public songs only, within a per-IP limit. */
async function guestAllowed(): Promise<boolean> {
  return checkRateLimits([{ policy: "guestStudioPerIp", subject: await clientIp() }]);
}

/**
 * Quick search in the studio: the workspace's songs first, then the public library.
 * Guests (`organizationId` null, no account) search the public library only.
 */
export async function studioSearchAction(
  query: string,
  organizationId: string | null,
): Promise<StudioSearchResult[]> {
  const user = await getCurrentUser();
  if (user ? !uuid.safeParse(organizationId).success : !(await guestAllowed())) return [];
  const supabase = await createClient();
  const q = String(query).slice(0, 200);
  const sort = q ? "relevance" : "title";
  const [own, pub] = await Promise.all([
    user && organizationId
      ? supabase.rpc("search_songs", {
          p_query: q,
          p_organization_id: organizationId,
          p_limit: 8,
          p_sort: sort,
        })
      : Promise.resolve({ data: [] as never[] }),
    supabase.rpc("search_songs", { p_query: q, p_limit: user ? 6 : 12, p_sort: sort }),
  ]);
  const map = (rows: typeof own.data, isPublic: boolean): StudioSearchResult[] =>
    (rows ?? []).map((r) => ({
      id: r.id,
      title: r.title_am,
      titleEn: r.title_en,
      line: r.matched_line || r.first_line,
      isPublic,
    }));
  return [...map(own.data, false), ...map(pub.data, true)];
}

/**
 * Songs ready to present: sections plus the singing order. Org songs use their own
 * organization's arrangement; public songs use the presenting workspace's arrangement.
 */
export async function loadSongsForPresentation(
  songIds: string[],
  organizationId: string | null,
): Promise<PresentationSong[]> {
  const ids = [...new Set(songIds)].filter((id) => uuid.safeParse(id).success).slice(0, 100);
  if (!ids.length) return [];
  const user = await getCurrentUser();
  if (!user) return loadPublicSongs(ids);
  if (!uuid.safeParse(organizationId).success) return [];
  const supabase = await createClient();
  const [songs, arrangements] = await Promise.all([
    supabase
      .from("songs")
      .select(
        "id, title_am, title_en, language, owner_organization_id, song_sections(id, type, number, label, lyrics, sort_order)",
      )
      .in("id", ids)
      .order("sort_order", { referencedTable: "song_sections" }),
    supabase
      .from("song_arrangements")
      .select("song_id, organization_id, sequence")
      .in("song_id", ids)
      .eq("is_default", true),
  ]);
  if (songs.error) throw songs.error;
  return (songs.data ?? []).map((song) => {
    const orgForOrder = song.owner_organization_id ?? organizationId;
    const sequence = arrangements.data?.find(
      (a) => a.song_id === song.id && a.organization_id === orgForOrder,
    )?.sequence;
    return {
      id: song.id,
      title: song.title_am,
      titleEn: song.title_en,
      lang: song.language === "en" ? "en" : "am",
      sections: song.song_sections.map((s) => ({
        id: s.id,
        type: s.type,
        number: s.number,
        label: s.label,
        lyrics: s.lyrics,
      })),
      arrangement: Array.isArray(sequence)
        ? sequence.filter((v): v is string => typeof v === "string")
        : [],
    };
  });
}

/** Guests: public, approved songs only, in their plain section order. */
async function loadPublicSongs(ids: string[]): Promise<PresentationSong[]> {
  if (!(await guestAllowed())) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("songs")
    .select(
      "id, title_am, title_en, language, song_sections(id, type, number, label, lyrics, sort_order)",
    )
    .in("id", ids)
    .eq("visibility", "public")
    .eq("status", "approved")
    .order("sort_order", { referencedTable: "song_sections" });
  if (error) throw error;
  return (data ?? []).map((song) => ({
    id: song.id,
    title: song.title_am,
    titleEn: song.title_en,
    lang: song.language === "en" ? "en" : "am",
    sections: song.song_sections.map((s) => ({
      id: s.id,
      type: s.type,
      number: s.number,
      label: s.label,
      lyrics: s.lyrics,
    })),
    arrangement: [],
  }));
}

const sequenceSchema = z.array(z.uuid()).max(200);

/**
 * Saves a song's singing order for one church (Spec §9.5: studio edits become an
 * organization-level arrangement, never a change to the song). An empty order means the
 * song's plain section order. RLS: editors and operators of that church.
 */
export async function saveChurchOrderAction(
  songId: string,
  organizationId: string,
  sequence: string[],
): Promise<{ ok: boolean }> {
  const parsed = sequenceSchema.safeParse(sequence);
  if (!uuid.safeParse(songId).success || !uuid.safeParse(organizationId).success || !parsed.success)
    return { ok: false };
  if (!(await getCurrentUser())) return { ok: false };
  const supabase = await createClient();
  const { data: sections } = await supabase
    .from("song_sections")
    .select("id")
    .eq("song_id", songId);
  const ids = new Set((sections ?? []).map((s) => s.id));
  if (!ids.size || !parsed.data.every((id) => ids.has(id))) return { ok: false };

  const { data: current } = await supabase
    .from("song_arrangements")
    .select("id")
    .eq("song_id", songId)
    .eq("organization_id", organizationId)
    .eq("is_default", true)
    .maybeSingle();
  if (parsed.data.length === 0) {
    if (!current) return { ok: true };
    const { data } = await supabase
      .from("song_arrangements")
      .delete()
      .eq("id", current.id)
      .select("id");
    return { ok: Boolean(data?.length) };
  }
  const { data, error } = current
    ? await supabase
        .from("song_arrangements")
        .update({ sequence: parsed.data })
        .eq("id", current.id)
        .select("id")
    : await supabase
        .from("song_arrangements")
        .insert({
          song_id: songId,
          organization_id: organizationId,
          name: "Default",
          sequence: parsed.data,
          is_default: true,
        })
        .select("id");
  return { ok: !error && Boolean(data?.length) };
}
