import type { MetadataRoute } from "next";

import { routing } from "@/i18n/routing";
import { isSupabaseConfigured } from "@/lib/env/public";
import { siteUrl } from "@/lib/seo";
import { createPublicClient } from "@/lib/supabase/public";

// Rebuilt at most hourly, so newly approved public songs reach search engines without a release.
export const revalidate = 3600;

/** Every language version of a path, for <xhtml:link hreflang> in the sitemap. */
function languages(path: string) {
  const base = siteUrl();
  return {
    ...Object.fromEntries(routing.locales.map((l) => [l, `${base}/${l}${path}`])),
    "x-default": `${base}/${routing.defaultLocale}${path}`,
  };
}

function entries(
  path: string,
  extra: Omit<MetadataRoute.Sitemap[number], "url" | "alternates">,
): MetadataRoute.Sitemap {
  const base = siteUrl();
  return routing.locales.map((l) => ({
    url: `${base}/${l}${path}`,
    alternates: { languages: languages(path) },
    ...extra,
  }));
}

/**
 * Public, approved songs only (what a visitor without an account can read). Demo songs from
 * supabase/seed.sql are left out: placeholder text shouldn't be in search results.
 */
async function publicSongs(): Promise<{ id: string; updatedAt: string }[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await createPublicClient()
      .from("songs")
      .select("id, updated_at, source_note")
      .eq("visibility", "public")
      .eq("status", "approved")
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .limit(20_000);
    if (error) throw error;
    return (data ?? [])
      .filter((s) => !(s.source_note ?? "").startsWith("DEMO DATA"))
      .map((s) => ({ id: s.id, updatedAt: s.updated_at }));
  } catch (error) {
    console.error("sitemap: songs unavailable", error);
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const songs = await publicSongs();
  return [
    ...entries("", { changeFrequency: "weekly", priority: 1 }),
    ...entries("/library", { changeFrequency: "daily", priority: 0.8 }),
    ...songs.flatMap((song) =>
      entries(`/songs/${song.id}`, {
        lastModified: new Date(song.updatedAt),
        changeFrequency: "monthly",
        priority: 0.6,
      }),
    ),
  ];
}
