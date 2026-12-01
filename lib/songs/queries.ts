import "server-only";

import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { SONG_LANGUAGES, type RightsStatus, type SongLanguage } from "@/lib/validation/song";
import type { Workspace } from "@/lib/workspaces/queries";

import type { SectionType } from "./sections";

export const PAGE_SIZE = 20;
const EDITOR_ROLES = new Set(["owner", "admin", "worship_leader"]);

export function canEditIn(workspace: Pick<Workspace, "role"> | undefined | null): boolean {
  return Boolean(workspace && EDITOR_ROLES.has(workspace.role));
}

// Library search params ------------------------------------------------------------------------

export const LIBRARY_SCOPES = ["mine", "church", "public"] as const;
export type LibraryScope = (typeof LIBRARY_SCOPES)[number];
export const LIBRARY_SORTS = ["relevance", "title", "recent"] as const;

const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);

export const libraryParamsSchema = z.object({
  q: z.preprocess(first, z.string().max(200).catch("")).default(""),
  scope: z.preprocess(first, z.enum(LIBRARY_SCOPES).catch("mine")).default("mine"),
  category: z.preprocess(first, z.uuid().optional().catch(undefined)),
  artist: z.preprocess(first, z.uuid().optional().catch(undefined)),
  album: z.preprocess(first, z.uuid().optional().catch(undefined)),
  lang: z.preprocess(first, z.enum(SONG_LANGUAGES).optional().catch(undefined)),
  fav: z.preprocess((v) => first(v) === "1", z.boolean()).default(false),
  sort: z.preprocess(first, z.enum(LIBRARY_SORTS).catch("relevance")).default("relevance"),
  page: z
    .preprocess((v) => Number(first(v) ?? 1), z.number().int().min(1).max(500).catch(1))
    .default(1),
});

export type LibraryParams = z.output<typeof libraryParamsSchema>;

/** Which organization a library scope shows (null = public library). */
export function scopeOrganization(
  scope: LibraryScope,
  workspaces: Workspace[],
  active: Workspace | null,
): { scope: LibraryScope; organization: Workspace | null } {
  const personal = workspaces.find((w) => w.type === "personal") ?? null;
  const church =
    active?.type === "church" ? active : (workspaces.find((w) => w.type === "church") ?? null);
  if (scope === "public") return { scope, organization: null };
  if (scope === "church" && church) return { scope, organization: church };
  return { scope: "mine", organization: personal };
}

export type SongListItem = Database["public"]["Functions"]["search_songs"]["Returns"][number];

export async function searchLibrary(params: LibraryParams, organizationId: string | null) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_songs", {
    p_query: params.q,
    p_organization_id: organizationId ?? undefined,
    p_category_id: params.category,
    p_artist_id: params.artist,
    p_album_id: params.album,
    p_language: params.lang,
    p_favorites_only: params.fav,
    p_sort: params.sort,
    p_limit: PAGE_SIZE,
    p_offset: (params.page - 1) * PAGE_SIZE,
  });
  if (error) throw error;
  const songs = data ?? [];
  return { songs, total: Number(songs[0]?.total_count ?? 0) };
}

// Catalogue options ---------------------------------------------------------------------------

export interface CatalogOption {
  value: string;
  label: string;
  keywords: string[];
}

export async function getCatalogOptions(organizationId: string | null) {
  const supabase = await createClient();
  const orgFilter = organizationId
    ? `organization_id.is.null,organization_id.eq.${organizationId}`
    : "organization_id.is.null";
  const [categories, artists, albums] = await Promise.all([
    supabase.from("categories").select("id, name_am, name_en").or(orgFilter).order("name_am"),
    supabase.from("artists").select("id, name_am, name_en").or(orgFilter).order("name_am"),
    supabase.from("albums").select("id, title_am, title_en").or(orgFilter).order("title_am"),
  ]);
  for (const r of [categories, artists, albums]) if (r.error) throw r.error;
  return {
    categories: (categories.data ?? []).map((c) => ({
      value: c.id,
      label: c.name_am,
      keywords: c.name_en ? [c.name_en] : [],
    })),
    artists: (artists.data ?? []).map((a) => ({
      value: a.id,
      label: a.name_am,
      keywords: a.name_en ? [a.name_en] : [],
    })),
    albums: (albums.data ?? []).map((a) => ({
      value: a.id,
      label: a.title_am,
      keywords: a.title_en ? [a.title_en] : [],
    })),
  } satisfies Record<string, CatalogOption[]>;
}

// Song detail ---------------------------------------------------------------------------------

export interface SongDetail {
  id: string;
  organizationId: string | null;
  titleAm: string;
  titleEn: string;
  transliteration: string;
  language: SongLanguage;
  key: string;
  tempo: number | null;
  categoryId: string | null;
  categoryName: string | null;
  albumId: string | null;
  albumTitle: string | null;
  rightsStatus: RightsStatus;
  copyrightOwner: string;
  licenseReference: string;
  sourceNote: string;
  visibility: "private" | "public";
  updatedAt: string;
  artists: { id: string; name: string }[];
  sections: {
    id: string;
    type: SectionType;
    label: string | null;
    number: number | null;
    lyrics: string;
  }[];
  arrangement: string[];
  isFavorite: boolean;
}

/** A song the caller can read (RLS), or null. `arrangementOrgId` picks whose order to use. */
export async function getSongDetail(
  songId: string,
  arrangementOrgId: string | null,
): Promise<SongDetail | null> {
  if (!z.uuid().safeParse(songId).success) return null;
  const supabase = await createClient();
  const { data: song, error } = await supabase
    .from("songs")
    .select(
      `id, owner_organization_id, title_am, title_en, transliteration, language, key, tempo,
       category_id, album_id, rights_status, copyright_owner, license_reference, source_note,
       visibility, updated_at,
       categories(name_am), albums(title_am),
       song_artists(role, artists(id, name_am)),
       song_sections(id, type, label, number, lyrics, sort_order)`,
    )
    .eq("id", songId)
    .order("sort_order", { referencedTable: "song_sections" })
    .maybeSingle();
  if (error) throw error;
  if (!song) return null;

  const orgForOrder = song.owner_organization_id ?? arrangementOrgId;
  const [arrangement, favorite] = await Promise.all([
    orgForOrder
      ? supabase
          .from("song_arrangements")
          .select("sequence")
          .eq("song_id", songId)
          .eq("organization_id", orgForOrder)
          .eq("is_default", true)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase.from("favorites").select("id").eq("song_id", songId).maybeSingle(),
  ]);

  const sequence = arrangement.data?.sequence;
  return {
    id: song.id,
    organizationId: song.owner_organization_id,
    titleAm: song.title_am,
    titleEn: song.title_en ?? "",
    transliteration: song.transliteration ?? "",
    language: song.language as SongLanguage,
    key: song.key ?? "",
    tempo: song.tempo,
    categoryId: song.category_id,
    categoryName: song.categories?.name_am ?? null,
    albumId: song.album_id,
    albumTitle: song.albums?.title_am ?? null,
    rightsStatus: song.rights_status,
    copyrightOwner: song.copyright_owner ?? "",
    licenseReference: song.license_reference ?? "",
    sourceNote: song.source_note ?? "",
    visibility: song.visibility,
    updatedAt: song.updated_at,
    artists: song.song_artists
      .filter((sa) => sa.role === "primary" && sa.artists)
      .map((sa) => ({ id: sa.artists!.id, name: sa.artists!.name_am })),
    sections: song.song_sections.map((s) => ({
      id: s.id,
      type: s.type,
      label: s.label,
      number: s.number,
      lyrics: s.lyrics,
    })),
    arrangement: Array.isArray(sequence)
      ? sequence.filter((v): v is string => typeof v === "string")
      : [],
    isFavorite: Boolean(favorite.data),
  };
}

// Dashboard lists ------------------------------------------------------------------------------

export interface SongLink {
  id: string;
  titleAm: string;
  titleEn: string | null;
}

export async function getRecentSongs(limit = 6): Promise<SongLink[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recent_songs")
    .select("last_opened_at, songs!inner(id, title_am, title_en, deleted_at)")
    .is("songs.deleted_at", null)
    .order("last_opened_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.songs.id,
    titleAm: r.songs.title_am,
    titleEn: r.songs.title_en,
  }));
}

export async function getFavoriteSongs(limit = 6): Promise<SongLink[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("favorites")
    .select("created_at, songs!inner(id, title_am, title_en, deleted_at)")
    .is("songs.deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.songs.id,
    titleAm: r.songs.title_am,
    titleEn: r.songs.title_en,
  }));
}
