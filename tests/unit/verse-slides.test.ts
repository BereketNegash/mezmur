/**
 * Sermon verses, step 2: splitting verse lists into slides, slide references, and moving a
 * verse to the previous/next slide. Verse text is placeholder wording (no Bible text).
 */
import { describe, expect, it } from "vitest";

import { textWidthEm, verseCapacity, wrappedLines } from "@/lib/verses/layout";
import type { VerseItem } from "@/lib/verses/schema";
import {
  buildVerseSlides,
  canMoveVerse,
  hasManualLayout,
  moveVerse,
  removeVerseAt,
  reorderVerse,
  resetLayout,
  slideReference,
  splitLongVerse,
  type VerseSlideOptions,
} from "@/lib/verses/slides";

const SHORT = "ይህ የማሳያ ጥቅስ ነው።"; // one line on a 16:9 slide
const MEDIUM = "ይህ የመጀመሪያው የማሳያ ጥቅስ ነው፤ ሰባኪው የሚያስገባው ጽሑፍ እዚህ ይታያል።"; // two lines
const SENTENCES = [
  MEDIUM,
  "ሁለተኛው የማሳያ ዓረፍተ ነገር ደግሞ በዚህ መስመር ላይ ይቀጥላል።",
  "ሦስተኛው ዓረፍተ ነገር ረዘም ያለ ነው፤ ረጅም ጥቅሶችም ሳይቆራረጡ በአንድ ላይ ይቀመጣሉ።",
];
const LONG = Array.from({ length: 12 }, (_, i) => SENTENCES[i % 3]).join(" ");

const WIDE: VerseSlideOptions = {
  mode: "auto",
  versesPerSlide: 2,
  capacity: verseCapacity({ w: 16, h: 9 }),
};
const fixed = (versesPerSlide: number): VerseSlideOptions => ({
  ...WIDE,
  mode: "fixed",
  versesPerSlide,
});

let counter = 0;
const verse = (
  reference: string,
  verseNumber: number | null,
  text: string,
  breakBefore: VerseItem["breakBefore"] = "auto",
): VerseItem => ({ id: `v${++counter}`, reference, verseNumber, text, breakBefore });

/** Verses `from`…`from + count - 1` of a chapter, all with the same placeholder text. */
const passage = (book: string, chapter: number, from: number, count: number, text = SHORT) =>
  Array.from({ length: count }, (_, i) => verse(`${book} ${chapter}፥${from + i}`, from + i, text));

const sizes = (slides: ReturnType<typeof buildVerseSlides>) => slides.map((s) => s.pieces.length);
const refs = (slides: ReturnType<typeof buildVerseSlides>) => slides.map((s) => s.reference);

describe("how much fits on a slide", () => {
  it("depends on the screen shape", () => {
    const wide = verseCapacity({ w: 16, h: 9 });
    expect(wide.lines).toBe(7);
    expect(wide.widthEm).toBeCloseTo(25.2, 1);
    const square = verseCapacity({ w: 4, h: 3 });
    expect(square.widthEm).toBeLessThan(wide.widthEm);
    expect(verseCapacity({ w: 9, h: 16 }).lines).toBeGreaterThan(wide.lines);
  });

  it("estimates Amharic text a little wider than Noto Sans Ethiopic draws it", () => {
    // Measured in Chromium: 30.3 em at weight 600.
    expect(textWidthEm(MEDIUM)).toBeGreaterThanOrEqual(30.3);
    expect(textWidthEm(MEDIUM)).toBeLessThan(30.3 * 1.1);
  });

  it("wraps paragraphs at spaces", () => {
    expect(wrappedLines(SHORT, 25)).toBe(1);
    expect(wrappedLines(MEDIUM, 25)).toBe(2);
    expect(wrappedLines(MEDIUM, 100)).toBe(1);
    expect(wrappedLines("", 25)).toBe(1);
    expect(wrappedLines("ሀ".repeat(80), 25)).toBe(3); // one very long word
  });
});

describe("automatic slides", () => {
  it("puts as many whole verses on a slide as fit, evenly over the fewest slides", () => {
    expect(sizes(buildVerseSlides(passage("ሮሜ", 5, 1, 5), WIDE))).toEqual([5]);
    // 12 one-line verses: 5 fit on a slide → 3 slides → 4 + 4 + 4 (not 5 + 5 + 2).
    expect(sizes(buildVerseSlides(passage("ሮሜ", 5, 1, 12), WIDE))).toEqual([4, 4, 4]);
    // Two-line verses: 3 fit → 3 + 2.
    expect(sizes(buildVerseSlides(passage("ሮሜ", 5, 1, 5, MEDIUM), WIDE))).toEqual([3, 2]);
  });

  it("never fills a slide past comfortable", () => {
    const verses = Array.from({ length: 30 }, (_, i) =>
      verse(`ሮሜ 8፥${i + 1}`, i + 1, SENTENCES.slice(0, (i % 3) + 1).join(" ")),
    );
    const slides = buildVerseSlides(verses, WIDE);
    expect(slides.every((s) => !s.overfull && s.lines <= WIDE.capacity.lines)).toBe(true);
    expect(slides.flatMap((s) => s.pieces.map((p) => p.verseId))).toEqual(verses.map((v) => v.id));
  });

  it("fits fewer verses on a narrower screen", () => {
    // Two lines on a 16:9 screen, three on a 4:3 one.
    const verses = passage("ሮሜ", 5, 1, 9, `${MEDIUM} ${SHORT}`);
    const square = { ...WIDE, capacity: verseCapacity({ w: 4, h: 3 }) };
    expect(buildVerseSlides(verses, square).length).toBeGreaterThan(
      buildVerseSlides(verses, WIDE).length,
    );
  });

  it("starts a new slide for a new passage", () => {
    const slides = buildVerseSlides(
      [...passage("ሮሜ", 5, 1, 2), verse("ዮሐ. 3:16", 16, SHORT), ...passage("ሮሜ", 8, 28, 1)],
      WIDE,
    );
    expect(refs(slides)).toEqual(["ሮሜ 5፥1-2", "ዮሐ. 3:16", "ሮሜ 8፥28"]);
  });

  it("shows each slide's reference and keeps the text and numbers", () => {
    const slides = buildVerseSlides(passage("ሮሜ", 5, 1, 12), WIDE);
    expect(refs(slides)).toEqual(["ሮሜ 5፥1-4", "ሮሜ 5፥5-8", "ሮሜ 5፥9-12"]);
    expect(slides[1]!.pieces[0]).toMatchObject({ number: 5, text: SHORT, part: 0, parts: 1 });
    expect(new Set(slides.map((s) => s.id)).size).toBe(3);
  });

  it("respects slide breaks the presenter set", () => {
    const verses = passage("ሮሜ", 5, 1, 4);
    verses[2]!.breakBefore = "before";
    expect(sizes(buildVerseSlides(verses, WIDE))).toEqual([2, 2]);
    // Joined verses stay together, even when that is more than fits (the slide is flagged).
    const joined = passage("ሮሜ", 5, 1, 4, MEDIUM).map((v, i) =>
      i > 0 ? { ...v, breakBefore: "join" as const } : v,
    );
    const [slide, ...rest] = buildVerseSlides(joined, WIDE);
    expect(rest).toEqual([]);
    expect(slide!.pieces).toHaveLength(4);
    expect(slide!.overfull).toBe(true);
  });

  it("returns no slides for an empty list", () => {
    expect(buildVerseSlides([], WIDE)).toEqual([]);
  });
});

describe("a fixed number of verses per slide", () => {
  it("puts that many verses on each slide", () => {
    expect(sizes(buildVerseSlides(passage("ሮሜ", 5, 1, 7), fixed(2)))).toEqual([2, 2, 2, 1]);
    expect(sizes(buildVerseSlides(passage("ሮሜ", 5, 1, 3), fixed(1)))).toEqual([1, 1, 1]);
    expect(sizes(buildVerseSlides(passage("ሮሜ", 5, 1, 12), fixed(6)))).toEqual([6, 6]);
  });

  it("starts again at a new passage", () => {
    const slides = buildVerseSlides(
      [...passage("ሮሜ", 5, 1, 3), ...passage("ዮሐ.", 3, 16, 2)],
      fixed(2),
    );
    expect(refs(slides)).toEqual(["ሮሜ 5፥1-2", "ሮሜ 5፥3", "ዮሐ. 3፥16-17"]);
  });

  it("flags slides with more text than fits comfortably", () => {
    // Three verses of three lines each are more than seven lines.
    const slides = buildVerseSlides(passage("ሮሜ", 5, 1, 6, `${MEDIUM} ${MEDIUM}`), fixed(3));
    expect(slides.map((s) => s.overfull)).toEqual([true, true]);
  });
});

describe("verses too long for one slide", () => {
  it("are split at the end of a sentence into even parts, each on its own slide", () => {
    const verses = [verse("ሮሜ 5፥1", 1, SHORT), verse("ሮሜ 5፥2", 2, LONG), verse("ሮሜ 5፥3", 3, SHORT)];
    const slides = buildVerseSlides(verses, WIDE);
    const long = slides.filter((s) => s.pieces[0]!.verseId === verses[1]!.id);
    expect(long.length).toBeGreaterThanOrEqual(2);
    expect(long.every((s) => !s.overfull && s.reference === "ሮሜ 5፥2")).toBe(true);
    expect(long.map((s) => s.pieces[0]!.number)).toEqual([2, ...long.slice(1).map(() => null)]);
    expect(long.map((s) => s.pieces[0]!.text).join(" ")).toBe(LONG);
    expect(long.every((s) => s.pieces[0]!.text.endsWith("።"))).toBe(true);
    // The verses around it keep their own slides.
    expect(slides[0]!.pieces.map((p) => p.number)).toEqual([1]);
    expect(slides[slides.length - 1]!.pieces.map((p) => p.number)).toEqual([3]);
    expect(new Set(slides.map((s) => s.id)).size).toBe(slides.length);
  });

  it("are split as evenly as possible", () => {
    const parts = splitLongVerse(LONG, 1, WIDE.capacity);
    const widths = parts.map(textWidthEm);
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(40);
  });

  it("fall back to clause marks, then to spaces between words", () => {
    const clauses = Array.from({ length: 24 }, () => "ይህ የማሳያ ቃል ነው፣").join(" ");
    const byClause = splitLongVerse(clauses, null, WIDE.capacity);
    expect(byClause.length).toBeGreaterThan(1);
    expect(byClause.every((p) => p.endsWith("፣"))).toBe(true);
    const words = Array.from({ length: 160 }, () => "ቃል").join(" ");
    const byWord = splitLongVerse(words, null, WIDE.capacity);
    expect(byWord.length).toBeGreaterThan(1);
    expect(byWord.join(" ")).toBe(words);
    expect(byWord.every((p) => wrappedLines(p, WIDE.capacity.widthEm) <= 7)).toBe(true);
  });
});

describe("slide references", () => {
  it("combines the verses on a slide", () => {
    expect(slideReference(passage("ሮሜ", 5, 1, 3))).toBe("ሮሜ 5፥1-3");
    expect(slideReference(passage("ሮሜ", 5, 3, 1))).toBe("ሮሜ 5፥3");
    expect(
      slideReference([
        ...passage("ሮሜ", 5, 1, 2),
        ...passage("ሮሜ", 5, 5, 1),
        ...passage("ሮሜ", 5, 6, 1),
      ]),
    ).toBe("ሮሜ 5፥1-2, 5-6");
    expect(slideReference([...passage("ሮሜ", 5, 5, 1), verse("ዮሐ. 3:16", 16, SHORT)])).toBe(
      "ሮሜ 5፥5; ዮሐ. 3:16",
    );
    expect(
      slideReference([verse("1ኛ ቆሮንቶስ 13፡4", 4, SHORT), verse("1ኛ ቆሮንቶስ 13፡5", 5, SHORT)]),
    ).toBe("1ኛ ቆሮንቶስ 13፡4-5");
  });

  it("uses the reference's own range for an unnumbered passage, and keeps odd ones as typed", () => {
    expect(slideReference([verse("ሮሜ 5፥1-5", null, SHORT)])).toBe("ሮሜ 5፥1-5");
    expect(slideReference([verse("መዝሙረ ዳዊት 23", null, SHORT)])).toBe("መዝሙረ ዳዊት 23");
    expect(slideReference([verse("የስብከቱ መግቢያ", null, SHORT)])).toBe("የስብከቱ መግቢያ");
    expect(slideReference([verse("", null, SHORT)])).toBe("");
  });
});

describe("moving a verse to the previous or next slide", () => {
  const twelve = () => passage("ሮሜ", 5, 1, 12); // [4, 4, 4]

  it("moves the first verse of a slide to the previous slide; other slides stay", () => {
    const verses = twelve();
    const slides = buildVerseSlides(verses, WIDE);
    const moved = moveVerse(verses, slides, verses[4]!.id, "previous");
    const after = buildVerseSlides(moved, WIDE);
    expect(sizes(after)).toEqual([5, 3, 4]);
    expect(refs(after)).toEqual(["ሮሜ 5፥1-5", "ሮሜ 5፥6-8", "ሮሜ 5፥9-12"]);
    expect(hasManualLayout(moved)).toBe(true);
  });

  it("moves the last verse of a slide to the next slide", () => {
    const verses = twelve();
    const moved = moveVerse(verses, buildVerseSlides(verses, WIDE), verses[3]!.id, "next");
    expect(refs(buildVerseSlides(moved, WIDE))).toEqual(["ሮሜ 5፥1-3", "ሮሜ 5፥4-8", "ሮሜ 5፥9-12"]);
  });

  it("gives the last verse a slide of its own", () => {
    const verses = twelve();
    const moved = moveVerse(verses, buildVerseSlides(verses, WIDE), verses[11]!.id, "next");
    expect(sizes(buildVerseSlides(moved, WIDE))).toEqual([4, 4, 3, 1]);
  });

  it("can bring a verse of another passage onto the slide", () => {
    const verses = [...passage("ሮሜ", 5, 1, 2), verse("ዮሐ. 3:16", 16, SHORT)];
    const moved = moveVerse(verses, buildVerseSlides(verses, WIDE), verses[2]!.id, "previous");
    expect(refs(buildVerseSlides(moved, WIDE))).toEqual(["ሮሜ 5፥1-2; ዮሐ. 3:16"]);
  });

  it("only moves verses at the edge of a slide, and never into a split verse", () => {
    const verses = twelve();
    const slides = buildVerseSlides(verses, WIDE);
    expect(canMoveVerse(slides, verses[0]!.id, "previous")).toBe(false);
    expect(canMoveVerse(slides, verses[5]!.id, "previous")).toBe(false);
    expect(canMoveVerse(slides, verses[5]!.id, "next")).toBe(false);
    expect(canMoveVerse(slides, verses[4]!.id, "previous")).toBe(true);
    expect(canMoveVerse(slides, verses[7]!.id, "next")).toBe(true);
    expect(moveVerse(verses, slides, verses[5]!.id, "next")).toBe(verses);

    const withLong = [
      verse("ሮሜ 5፥1", 1, SHORT),
      verse("ሮሜ 5፥2", 2, LONG),
      verse("ሮሜ 5፥3", 3, SHORT),
    ];
    const longSlides = buildVerseSlides(withLong, WIDE);
    expect(canMoveVerse(longSlides, withLong[0]!.id, "next")).toBe(false);
    expect(canMoveVerse(longSlides, withLong[1]!.id, "previous")).toBe(false);
    expect(canMoveVerse(longSlides, withLong[2]!.id, "previous")).toBe(false);
    // Alone on the last slide: there's no next slide to make.
    expect(canMoveVerse(longSlides, withLong[2]!.id, "next")).toBe(false);
  });

  it("keeps new verses added after a move automatic", () => {
    const verses = twelve();
    const moved = moveVerse(verses, buildVerseSlides(verses, WIDE), verses[4]!.id, "previous");
    const more = [...moved, ...passage("ሮሜ", 5, 13, 1)];
    expect(sizes(buildVerseSlides(more, WIDE))).toEqual([5, 3, 5]);
  });

  it("goes back to the automatic layout", () => {
    const verses = twelve();
    const moved = moveVerse(verses, buildVerseSlides(verses, WIDE), verses[4]!.id, "previous");
    const reset = resetLayout(moved);
    expect(hasManualLayout(reset)).toBe(false);
    expect(sizes(buildVerseSlides(reset, WIDE))).toEqual([4, 4, 4]);
  });

  it("keeps hand-arranged slides apart when their first verse is deleted or moved away", () => {
    const verses = twelve();
    // Slides [1-5] [6-8] [9-12] arranged by hand.
    const moved = moveVerse(verses, buildVerseSlides(verses, WIDE), verses[4]!.id, "previous");
    const deleted = removeVerseAt(moved, 5); // verse 6 started the second slide
    expect(refs(buildVerseSlides(deleted, WIDE))).toEqual(["ሮሜ 5፥1-5", "ሮሜ 5፥7-8", "ሮሜ 5፥9-12"]);
    const reordered = reorderVerse(moved, 5, 11); // verse 6 to the end
    expect(reordered[5]!.breakBefore).toBe("before");
    expect(reordered[11]).toMatchObject({ id: verses[5]!.id, breakBefore: "auto" });
    expect(refs(buildVerseSlides(reordered, WIDE))).toEqual([
      "ሮሜ 5፥1-5",
      "ሮሜ 5፥7-8",
      "ሮሜ 5፥9-12, 6",
    ]);
    expect(reorderVerse(verses, 2, 2)).toBe(verses);
  });
});
