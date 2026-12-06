/**
 * Verse slides → what the stage draws. Shared by the editor preview and the studio, so the
 * preview shows exactly what the projector will.
 */
import type { PresenterSlide } from "@/lib/presentation/presenter";
import type { SlideContent } from "@/lib/presentation/schema";

import type { VerseSlide } from "./slides";

const ETHIOPIC = /\p{Script=Ethiopic}/u;
/** Mirrors the protocol limits (`slideVersesSchema`, `slideContentSchema`). */
const MAX_ITEMS = 40;
const MAX_LINE = 2000;

/**
 * The stage content for one verse slide. `key` identifies the slide for transitions (for
 * example the list and slide id); the text is added so an edit counts as a new slide.
 */
export function verseSlideContent(slide: VerseSlide, key: string): SlideContent {
  const items = slide.pieces
    .slice(0, MAX_ITEMS)
    .map((p) => ({ number: p.number, text: p.text.slice(0, 4000) }));
  const text = items.map((i) => i.text).join(" ");
  // Older display windows ignore `verses` and show these lines instead.
  const lines = [
    ...(slide.reference ? [slide.reference] : []),
    ...items.map((i) => (i.number !== null ? `${i.number} ${i.text}` : i.text)),
  ]
    .slice(0, MAX_ITEMS)
    .map((line) => line.slice(0, MAX_LINE));
  return {
    key: `${key}:${hash(`${slide.reference}\n${lines.join("\n")}`)}`.slice(0, 300),
    lines,
    secondary: null,
    lang: ETHIOPIC.test(`${slide.reference} ${text}`) ? "am" : "en",
    verses: { reference: slide.reference.slice(0, 400), items },
  };
}

/** A short, stable fingerprint of a string (FNV-1a, base 36). */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * Verse slides as studio slides. The id carries the text's fingerprint, so an edited verse
 * reaches the projector as a new slide.
 */
export function versePresenterSlides(slides: VerseSlide[]): PresenterSlide[] {
  return slides.map((slide, index) => {
    const content = verseSlideContent(slide, slide.id);
    const first = slide.pieces[0];
    return {
      id: content.key,
      sectionId: "",
      occurrence: index,
      sectionType: "custom",
      sectionNumber: null,
      sectionLabel: slide.reference || null,
      part: first?.part ?? 0,
      partCount: first?.parts ?? 1,
      lines: content.lines,
      verses: content.verses,
      lang: content.lang,
    };
  });
}
