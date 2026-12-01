import { z } from "zod";

import { SECTION_TYPES } from "@/lib/songs/sections";

export const SONG_LANGUAGES = ["am", "en", "ti", "om", "gez", "other"] as const;
export type SongLanguage = (typeof SONG_LANGUAGES)[number];

export const RIGHTS_STATUSES = [
  "unknown",
  "church_use_only",
  "permission_granted",
  "public_domain",
  "restricted",
] as const;
export type RightsStatus = (typeof RIGHTS_STATUSES)[number];

/** Text is stored exactly as typed, except for Unicode NFC normalization (Spec §8). */
const nfc = (max: number) =>
  z
    .string()
    .max(max, { error: "tooLong" })
    .transform((v) => v.normalize("NFC"));

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: "tooLong" })
    .transform((v) => v.normalize("NFC"))
    .default("");

export const sectionSchema = z.object({
  id: z.uuid(),
  type: z.enum(SECTION_TYPES),
  label: z.string().trim().max(40, { error: "tooLong" }).nullable().default(null),
  number: z.number().int().min(1).max(99).nullable().default(null),
  lyrics: nfc(5000).transform((v) => v.replace(/\r\n?/g, "\n")),
});

export const songSchema = z
  .object({
    id: z.uuid(),
    organizationId: z.uuid(),
    titleAm: z
      .string()
      .trim()
      .min(1, { error: "titleRequired" })
      .max(200, { error: "tooLong" })
      .transform((v) => v.normalize("NFC")),
    titleEn: optionalText(200),
    transliteration: optionalText(200),
    language: z.enum(SONG_LANGUAGES).default("am"),
    key: optionalText(12),
    tempo: z.number().int().min(20).max(300).nullable().default(null),
    categoryId: z.uuid().nullable().default(null),
    albumId: z.uuid().nullable().default(null),
    artistIds: z.array(z.uuid()).max(10).default([]),
    rightsStatus: z.enum(RIGHTS_STATUSES).default("unknown"),
    copyrightOwner: optionalText(200),
    licenseReference: optionalText(500),
    sourceNote: optionalText(1000),
    sections: z.array(sectionSchema).max(100, { error: "tooManySections" }),
    /** Singing order (section ids, repeats allowed). Empty = plain section order. */
    arrangement: z.array(z.uuid()).max(200).default([]),
  })
  .refine(
    (song) => {
      const ids = new Set(song.sections.map((s) => s.id));
      return song.arrangement.every((id) => ids.has(id));
    },
    { error: "arrangementInvalid", path: ["arrangement"] },
  )
  .refine((song) => new Set(song.sections.map((s) => s.id)).size === song.sections.length, {
    error: "duplicateSectionIds",
    path: ["sections"],
  });

export type SongInput = z.input<typeof songSchema>;
export type Song = z.output<typeof songSchema>;
export type SongSection = z.output<typeof sectionSchema>;

/** Shape expected by the `public.save_song(jsonb)` database function. */
export function toSavePayload(song: Song) {
  return {
    id: song.id,
    organization_id: song.organizationId,
    title_am: song.titleAm,
    title_en: song.titleEn,
    transliteration: song.transliteration,
    language: song.language,
    key: song.key,
    tempo: song.tempo,
    category_id: song.categoryId,
    album_id: song.albumId,
    rights_status: song.rightsStatus,
    copyright_owner: song.copyrightOwner,
    license_reference: song.licenseReference,
    source_note: song.sourceNote,
    sections: song.sections.map((s) => ({
      id: s.id,
      type: s.type,
      label: s.label ?? "",
      number: s.number,
      lyrics: s.lyrics,
    })),
    arrangement: song.arrangement,
    artist_ids: song.artistIds,
  };
}
