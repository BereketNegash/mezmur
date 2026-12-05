/**
 * Bible references as presenters type them: "ሮሜ 5፥1-5", "ዮሐ. 3:16", "1ኛ ቆሮንቶስ 13፡4–7",
 * "Romans 8:28", "መዝሙረ ዳዊት 23". Pure functions; no Bible data — the book is whatever the
 * presenter wrote. References we can't read (e.g. "ሮሜ 5፥1, 3" or "ኢሳ 52፥13–53፥12") are kept
 * as typed and simply not split or combined.
 */

export interface ParsedReference {
  /** Book as written, spaces tidied: "ሮሜ", "1ኛ ቆሮንቶስ", "ዮሐ." */
  book: string;
  chapter: number;
  /** Chapter–verse separator as written: ":" "፥" "፡" or "." */
  separator: string;
  /** First verse, or null for a whole chapter ("መዝሙረ ዳዊት 23"). */
  from: number | null;
  /** Last verse of a range; null for a single verse or a whole chapter. */
  to: number | null;
}

const SEPARATORS = ":፥፡.";
const WITH_VERSES = /^(.*?\S)\s*(\d{1,3})\s*([:፥፡.])\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?$/u;
const CHAPTER_ONLY = /^(.*?\S)\s+(\d{1,3})$/u;
const HAS_LETTER = /\p{L}/u;
// A book name has letters and never a chapter:verse separator, comma or dash in it
// ("ሮሜ 5፥1, 3" or "ኢሳ 52፥13–53፥12" are not "book + chapter").
const isBook = (s: string) => HAS_LETTER.test(s) && !/[:፥፡,;–—-]|\d$/u.test(s);
const ETHIOPIC = /\p{Script=Ethiopic}/u;

const tidy = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim();

/** Reads a reference, or returns null when it isn't "Book chapter[:verse[-verse]]". */
export function parseReference(input: string): ParsedReference | null {
  const text = tidy(input);
  const full = WITH_VERSES.exec(text);
  if (full) {
    const [, book, chapter, separator, from, to] = full;
    if (!isBook(book!)) return null;
    const a = Number(from);
    const b = to === undefined ? null : Number(to);
    if (b !== null && b < a) return null;
    return {
      book: book!.trim(),
      chapter: Number(chapter),
      separator: separator!,
      from: a,
      to: b === a ? null : b,
    };
  }
  const chapterOnly = CHAPTER_ONLY.exec(text);
  if (chapterOnly && isBook(chapterOnly[1]!)) {
    const book = chapterOnly[1]!.trim();
    return {
      book,
      chapter: Number(chapterOnly[2]),
      // Amharic references conventionally use "፥" between chapter and verse.
      separator: ETHIOPIC.test(book) ? "፥" : ":",
      from: null,
      to: null,
    };
  }
  return null;
}

/** "ሮሜ 5፥1-3" (a range), "ሮሜ 5፥3" (one verse) or "ሮሜ 5" (whole chapter). */
export function formatReference(
  ref: Pick<ParsedReference, "book" | "chapter" | "separator">,
  from: number | null,
  to: number | null = null,
): string {
  const head = `${ref.book} ${ref.chapter}`;
  if (from === null) return head;
  return to !== null && to !== from
    ? `${head}${ref.separator}${from}-${to}`
    : `${head}${ref.separator}${from}`;
}

/** True for separators this module understands (used by the form's hint). */
export function isSeparator(char: string): boolean {
  return char.length === 1 && SEPARATORS.includes(char);
}

/** Number of verses a reference names (1 for a single verse; null when unknown). */
export function verseCount(ref: ParsedReference | null): number | null {
  if (!ref || ref.from === null) return null;
  return ref.to === null ? 1 : ref.to - ref.from + 1;
}
