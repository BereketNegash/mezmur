#!/usr/bin/env node
/**
 * `pnpm catalog:import` — loads the singer/album catalogue (data/catalog/*.json) into the
 * database as platform entries (visible to everyone). Safe to run again: entries are matched
 * by singer slug and album title and updated in place; nothing is ever deleted.
 *
 * Uses SUPABASE_SECRET_KEY (server-only) from the environment or .env.local.
 */
import { existsSync, readFileSync } from "node:fs";

import { createClient } from "@supabase/supabase-js";

const file = process.argv[2] ?? "data/catalog/ethiopian-gospel.json";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY (run `pnpm env:local`).");
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false } });
const { artists } = JSON.parse(readFileSync(file, "utf8"));
const counts = { artistsAdded: 0, artistsUpdated: 0, albumsAdded: 0, albumsUpdated: 0 };

function check(error, what) {
  if (error) {
    console.error(`Failed to save ${what}: ${error.message}`);
    process.exit(1);
  }
}

for (const artist of artists) {
  const fields = {
    name_am: artist.nameAm,
    name_en: artist.nameEn,
    kind: artist.kind,
    links: { sources: artist.sources },
  };
  const { data: existing, error } = await db
    .from("artists")
    .select("id")
    .is("organization_id", null)
    .eq("slug", artist.slug)
    .maybeSingle();
  check(error, artist.nameEn);
  let artistId = existing?.id;
  if (artistId) {
    check((await db.from("artists").update(fields).eq("id", artistId)).error, artist.nameEn);
    counts.artistsUpdated += 1;
  } else {
    const { data, error: insertError } = await db
      .from("artists")
      .insert({
        ...fields,
        slug: artist.slug,
        organization_id: null,
        verification_status: "unverified",
      })
      .select("id")
      .single();
    check(insertError, artist.nameEn);
    artistId = data.id;
    counts.artistsAdded += 1;
  }

  for (const album of artist.albums) {
    const albumFields = {
      title_en: album.titleEn,
      release_year: album.year ?? null,
      language: "am",
    };
    const { data: found, error: findError } = await db
      .from("albums")
      .select("id")
      .is("organization_id", null)
      .eq("primary_artist_id", artistId)
      .eq("title_am", album.titleAm)
      .maybeSingle();
    check(findError, album.titleEn);
    if (found) {
      check((await db.from("albums").update(albumFields).eq("id", found.id)).error, album.titleEn);
      counts.albumsUpdated += 1;
    } else {
      check(
        (
          await db.from("albums").insert({
            ...albumFields,
            title_am: album.titleAm,
            primary_artist_id: artistId,
            organization_id: null,
          })
        ).error,
        album.titleEn,
      );
      counts.albumsAdded += 1;
    }
  }
}

console.log(
  `Singers: ${counts.artistsAdded} added, ${counts.artistsUpdated} updated. ` +
    `Albums: ${counts.albumsAdded} added, ${counts.albumsUpdated} updated.`,
);
