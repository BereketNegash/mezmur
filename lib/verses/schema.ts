/**
 * Sermon verse list data shapes, shared by the editor (client) and the save action (server).
 * The database checks the same limits again.
 */
import { z } from "zod";

export const MAX_VERSES = 500;
export const VERSE_BREAKS = ["auto", "before", "join"] as const;
export const SLIDE_MODES = ["auto", "fixed"] as const;

export const verseItemSchema = z.object({
  id: z.uuid(),
  reference: z.string().trim().max(120),
  verseNumber: z.number().int().min(1).max(999).nullable(),
  text: z.string().trim().min(1).max(4000),
  breakBefore: z.enum(VERSE_BREAKS).default("auto"),
});
export type VerseItem = z.infer<typeof verseItemSchema>;

export const verseListSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  title: z.string().trim().min(1).max(160),
  slideMode: z.enum(SLIDE_MODES).default("auto"),
  versesPerSlide: z.number().int().min(1).max(6).default(2),
  items: z.array(verseItemSchema).max(MAX_VERSES),
});
export type VerseList = z.infer<typeof verseListSchema>;

/** The JSON `save_verse_list` expects. */
export function toSavePayload(list: VerseList) {
  return {
    id: list.id,
    organization_id: list.organizationId,
    title: list.title.trim(),
    slide_mode: list.slideMode,
    verses_per_slide: list.versesPerSlide,
    items: list.items.map((v) => ({
      id: v.id,
      reference: v.reference.trim(),
      verse_number: v.verseNumber,
      text: v.text.trim(),
      break_before: v.breakBefore,
    })),
  };
}

/** A list as the studio presents it (embedded in set entries, so it also works offline). */
export const presentationVerseListSchema = z.object({
  id: z.uuid(),
  title: z.string().max(160),
  slideMode: z.enum(SLIDE_MODES).catch("auto"),
  versesPerSlide: z.number().int().min(1).max(6).catch(2),
  items: z.array(verseItemSchema).max(MAX_VERSES),
});
export type PresentationVerseList = z.infer<typeof presentationVerseListSchema>;
