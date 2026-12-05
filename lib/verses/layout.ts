/**
 * Verse slide geometry, shared by the slide splitter (how much fits) and the renderer (how
 * it looks), so the preview and the projector agree. Sizes are on the reference stage
 * (1920 px on the long side, see `lib/presentation/aspect.ts`).
 *
 * Text width is estimated from character classes measured with Noto Sans Ethiopic
 * (semi-bold): in running Amharic text a syllable is ≈ 0.68 em wide (0.64–0.8 em across
 * the syllabary), a space 0.26 em, "።" 0.53 em, digits 0.5 em. The estimate leans slightly
 * wide so slides are never fuller than "comfortable".
 */
import { stageSize } from "@/lib/presentation/aspect";
import type { Aspect } from "@/lib/presentation/schema";

export const VERSE_LAYOUT = {
  /** Comfortable verse text size: share of the stage's shorter side (≈ 67 px at 1080 p). */
  fontSize: 0.062,
  /** Equal space on the left and the right, as a share of the stage width. */
  marginX: 0.06,
  /** Space above and below, as a share of the stage height. */
  marginY: 0.07,
  lineHeight: 1.45,
  /** The reference line ("ሮሜ 5፥1-3") in em of the verse text. */
  referenceSize: 0.7,
  /** Height of the reference line plus the space under it, in em. */
  header: 1.5,
  /** Space between two verses, in em. */
  verseGap: 0.4,
  /** Verse numbers, in em. */
  numberSize: 0.5,
  /** Space after a verse number, in em. */
  numberGap: 0.25,
  /** A slide is filled to at most this share of the lines that physically fit. */
  comfort: 0.85,
} as const;

/** The stage's own margins that a verse slide shares with lyric slides. */
export interface VerseFrameOptions {
  /** The theme's safe area: % of the shorter side kept clear on every edge. */
  safeArea?: number;
  /** Extra space kept clear at the bottom for the church-name footer (reference px). */
  footerReserve?: number;
}

/** Where verse text goes on the reference stage, and its comfortable size (all in px). */
export interface VerseFrame {
  width: number;
  height: number;
  /** Equal space on the left and the right. */
  padX: number;
  padTop: number;
  padBottom: number;
  /** Comfortable verse text size. */
  font: number;
}

/**
 * The verse text area: the verse margins, or the theme's safe area when that is larger, so
 * the left and right space are always equal and nothing goes where lyrics wouldn't.
 */
export function verseFrame(aspect: Aspect, options: VerseFrameOptions = {}): VerseFrame {
  const { width, height } = stageSize(aspect);
  const short = Math.min(width, height);
  const safe = (short * (options.safeArea ?? 0)) / 100;
  const padY = Math.max(height * VERSE_LAYOUT.marginY, safe);
  return {
    width,
    height,
    padX: Math.max(width * VERSE_LAYOUT.marginX, safe),
    padTop: padY,
    padBottom: Math.max(padY, safe + (options.footerReserve ?? 0)),
    font: short * VERSE_LAYOUT.fontSize,
  };
}

export interface VerseCapacity {
  /** Width of one text line, in em. */
  widthEm: number;
  /** Lines one slide holds comfortably. */
  lines: number;
}

/** How much verse text fits comfortably on a slide of this shape (and theme margins). */
export function verseCapacity(aspect: Aspect, options: VerseFrameOptions = {}): VerseCapacity {
  const f = verseFrame(aspect, options);
  const widthEm = (f.width - 2 * f.padX) / f.font;
  const heightEm = (f.height - f.padTop - f.padBottom) / f.font - VERSE_LAYOUT.header;
  const lines = Math.floor((heightEm / VERSE_LAYOUT.lineHeight) * VERSE_LAYOUT.comfort);
  return { widthEm, lines: Math.max(2, lines) };
}

/** Space between verses, in lines. */
export const VERSE_GAP_LINES = VERSE_LAYOUT.verseGap / VERSE_LAYOUT.lineHeight;

const SPACE = 0.27;
/** "።", "፧" and "፨" are wider than the other Ethiopic punctuation marks. */
const ETHIOPIC_FULL_STOP = /[።፧፨]/u;
const ETHIOPIC_PUNCTUATION = /[፠-፦]/u;
const ETHIOPIC = /\p{Script=Ethiopic}/u;
const WIDE = /[\p{Lu}MWmw@%&]/u;

let segmenter: Intl.Segmenter | undefined;

/** Estimated width of a run of text without line breaks, in em. */
export function textWidthEm(text: string): number {
  segmenter ??= new Intl.Segmenter(undefined, { granularity: "grapheme" });
  let width = 0;
  for (const { segment } of segmenter.segment(text)) {
    if (/\s/u.test(segment)) width += SPACE;
    else if (ETHIOPIC_FULL_STOP.test(segment)) width += 0.56;
    else if (ETHIOPIC_PUNCTUATION.test(segment)) width += 0.45;
    else if (ETHIOPIC.test(segment)) width += 0.7;
    else if (WIDE.test(segment)) width += 0.7;
    else width += 0.52;
  }
  return width;
}

/** Width taken by a small verse number and the space after it, in em. */
export function numberWidthEm(number: number | null): number {
  if (number === null) return 0;
  return String(number).length * 0.52 * VERSE_LAYOUT.numberSize + VERSE_LAYOUT.numberGap;
}

/**
 * Lines a paragraph takes when wrapped at spaces into lines `widthEm` wide; the first line
 * starts `indentEm` in (after the verse number). A word wider than a line wraps by itself.
 */
export function wrappedLines(text: string, widthEm: number, indentEm = 0): number {
  const words = text.split(/\s+/u).filter(Boolean);
  let lines = 1;
  let used = indentEm;
  let empty = true;
  for (const word of words) {
    const w = textWidthEm(word);
    const next = empty ? used + w : used + SPACE + w;
    if (next <= widthEm || (empty && used === 0)) {
      used = next;
    } else {
      lines += 1;
      used = w;
    }
    empty = false;
    // A single word wider than the line spills onto further lines.
    while (used > widthEm) {
      lines += 1;
      used -= widthEm;
    }
  }
  return lines;
}
