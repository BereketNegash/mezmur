import "server-only";

import { getEntitlements, storageUsed } from "@/lib/entitlements";
import { themeSchema, type Theme } from "@/lib/presentation/schema";
import { createClient } from "@/lib/supabase/server";

export const MEDIA_BUCKET = "org-media";
/** Signed URLs for presenting last a whole service day. */
export const SIGNED_URL_SECONDS = 12 * 60 * 60;

export interface UploadedBackground {
  /** "upload:<uuid>" — the id used in theme settings. */
  ref: string;
  id: string;
  name: string;
  kind: "image" | "video";
  url: string | null;
  fileSize: number;
}

export interface SavedTheme {
  id: string;
  name: string;
  theme: Theme;
}

export interface StudioMedia {
  uploads: UploadedBackground[];
  favorites: string[];
  themes: SavedTheme[];
  defaultThemeId: string | null;
  logoUrl: string | null;
  usage: { used: number; limit: number };
  limits: { imageBytes: number; videoBytes: number; videoBackgrounds: boolean };
}

/**
 * Themes and backgrounds are extras: if they can't be loaded, the studio still opens with the
 * built-in looks, and the server log says why (most often a database that is missing a recent
 * migration on a developer's computer).
 */
function reportMediaError(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  const message = (error as { message?: string } | null)?.message ?? String(error);
  const missingSchema = code === "42P01" || code === "42703";
  console.error(
    `[mezmur] Could not load the church's themes and backgrounds: ${message}.` +
      (missingSchema
        ? ' The database is missing recent changes: on a development computer run "pnpm db:reset" (this erases local data), then restart the app.'
        : ""),
  );
}

/** Saved themes of an organization, skipping any whose settings no longer validate. */
export async function listThemes(organizationId: string): Promise<SavedTheme[]> {
  try {
    return await loadThemes(organizationId);
  } catch (error) {
    reportMediaError(error);
    return [];
  }
}

async function loadThemes(organizationId: string): Promise<SavedTheme[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("themes")
    .select("id, name, settings")
    .eq("organization_id", organizationId)
    .order("name");
  if (error) throw error;
  return (data ?? []).flatMap((row) => {
    const parsed = themeSchema.safeParse(row.settings);
    return parsed.success ? [{ id: row.id, name: row.name, theme: parsed.data }] : [];
  });
}

/** Everything the studio's appearance panel needs for one organization. */
export async function getStudioMedia(organizationId: string): Promise<StudioMedia> {
  try {
    return await loadStudioMedia(organizationId);
  } catch (error) {
    reportMediaError(error);
    const entitlements = await getEntitlements(organizationId);
    return {
      uploads: [],
      favorites: [],
      themes: [],
      defaultThemeId: null,
      logoUrl: null,
      usage: { used: 0, limit: entitlements.limits.storageBytes },
      limits: {
        imageBytes: entitlements.limits.imageBytes,
        videoBytes: entitlements.limits.videoBytes,
        videoBackgrounds: entitlements.features.videoBackgrounds,
      },
    };
  }
}

async function loadStudioMedia(organizationId: string): Promise<StudioMedia> {
  const supabase = await createClient();
  const [backgrounds, favorites, themes, org, entitlements, used] = await Promise.all([
    supabase
      .from("backgrounds")
      .select("id, name, kind, storage_path, file_size")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    supabase
      .from("background_favorites")
      .select("background_ref")
      .eq("organization_id", organizationId),
    loadThemes(organizationId),
    supabase
      .from("organizations")
      .select("default_theme_id, logo_path")
      .eq("id", organizationId)
      .maybeSingle(),
    getEntitlements(organizationId),
    storageUsed(organizationId),
  ]);
  const rows = backgrounds.data ?? [];
  const paths = [
    ...rows.map((r) => r.storage_path),
    ...(org.data?.logo_path ? [org.data.logo_path] : []),
  ];
  const signed = paths.length
    ? ((await supabase.storage.from(MEDIA_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS))
        .data ?? [])
    : [];
  const urlFor = (path: string) => signed.find((s) => s.path === path)?.signedUrl ?? null;

  return {
    uploads: rows.map((r) => ({
      ref: `upload:${r.id}`,
      id: r.id,
      name: r.name,
      kind: r.kind,
      url: urlFor(r.storage_path),
      fileSize: Number(r.file_size),
    })),
    favorites: (favorites.data ?? []).map((f) => f.background_ref),
    themes,
    defaultThemeId: org.data?.default_theme_id ?? null,
    logoUrl: org.data?.logo_path ? urlFor(org.data.logo_path) : null,
    usage: { used, limit: entitlements.limits.storageBytes },
    limits: {
      imageBytes: entitlements.limits.imageBytes,
      videoBytes: entitlements.limits.videoBytes,
      videoBackgrounds: entitlements.features.videoBackgrounds,
    },
  };
}

/** The looks a slide preview can use: the church's saved themes and their backgrounds. */
export interface SlideLooks {
  themes: SavedTheme[];
  defaultThemeId: string | null;
  uploads: { ref: string; kind: "image" | "video"; url: string | null }[];
  /** The church name for the footer (empty for a personal workspace). */
  logoText: string;
}

/**
 * A lighter `getStudioMedia` for previews outside the studio. Falls back to the built-in
 * looks only if the church's themes can't be loaded.
 */
export async function getSlideLooks(organizationId: string): Promise<SlideLooks> {
  try {
    const supabase = await createClient();
    const [backgrounds, themes, org] = await Promise.all([
      supabase
        .from("backgrounds")
        .select("id, kind, storage_path")
        .eq("organization_id", organizationId),
      loadThemes(organizationId),
      supabase
        .from("organizations")
        .select("default_theme_id, name, type")
        .eq("id", organizationId)
        .maybeSingle(),
    ]);
    if (backgrounds.error) throw backgrounds.error;
    if (org.error) throw org.error;
    const rows = backgrounds.data ?? [];
    const signed = rows.length
      ? ((
          await supabase.storage.from(MEDIA_BUCKET).createSignedUrls(
            rows.map((r) => r.storage_path),
            SIGNED_URL_SECONDS,
          )
        ).data ?? [])
      : [];
    return {
      themes,
      defaultThemeId: org.data?.default_theme_id ?? null,
      uploads: rows.map((r) => ({
        ref: `upload:${r.id}`,
        kind: r.kind,
        url: signed.find((s) => s.path === r.storage_path)?.signedUrl ?? null,
      })),
      logoText: org.data?.type === "church" ? org.data.name : "",
    };
  } catch (error) {
    reportMediaError(error);
    return { themes: [], defaultThemeId: null, uploads: [], logoText: "" };
  }
}
