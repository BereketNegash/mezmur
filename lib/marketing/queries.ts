import "server-only";

import { isSupabaseConfigured } from "@/lib/env/public";
import { createPublicClient } from "@/lib/supabase/public";

export interface CatalogSinger {
  id: string;
  nameAm: string;
  nameEn: string;
}

/** Slug of the clearly-labelled demo artist from supabase/seed.sql (never shown as a singer). */
const DEMO_ARTIST_SLUG = "demo-artist";

/**
 * Singers from the shared catalogue (platform artists), for the homepage. Read as an
 * anonymous visitor so the page can be cached. Returns [] if the database can't be reached:
 * the homepage then simply leaves the section out.
 */
export async function getCatalogSingers(): Promise<CatalogSinger[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await createPublicClient()
      .from("artists")
      .select("id, name_am, name_en, slug")
      .is("organization_id", null)
      .is("deleted_at", null)
      .neq("slug", DEMO_ARTIST_SLUG)
      .order("name_en")
      .limit(60);
    if (error) throw error;
    return (data ?? []).map((a) => ({ id: a.id, nameAm: a.name_am, nameEn: a.name_en ?? "" }));
  } catch (error) {
    console.error("homepage: singers unavailable", error);
    return [];
  }
}
