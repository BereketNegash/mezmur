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

/** Saved themes of an organization, skipping any whose settings no longer validate. */
export async function listThemes(organizationId: string): Promise<SavedTheme[]> {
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
    listThemes(organizationId),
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
