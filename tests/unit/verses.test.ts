/**
 * Sermon verses, step 1: references and splitting pasted passages into verses.
 * The verse text below is placeholder wording written for these tests (no Bible text).
 */
import { describe, expect, it } from "vitest";

import { formatReference, parseReference, verseCount } from "@/lib/verses/reference";
import { ethiopicNumber, splitPassage } from "@/lib/verses/split";

const A = "ይህ የመጀመሪያው የማሳያ ቁጥር ነው።";
const B = "ሁለተኛው ቁጥር ደግሞ እዚህ አለ።";
const C = "ሦስተኛው ቁጥር በዚህ ያበቃል።";

const numbers = (r: ReturnType<typeof splitPassage>) => r.verses.map((v) => v.number);
const texts = (r: ReturnType<typeof splitPassage>) => r.verses.map((v) => v.text);
const refs = (r: ReturnType<typeof splitPassage>) => r.verses.map((v) => v.reference);

describe("reading references", () => {
  it("reads book, chapter, separator and verse range as typed", () => {
    expect(parseReference("ሮሜ 5፥1-5")).toEqual({
      book: "ሮሜ",
      chapter: 5,
      separator: "፥",
      from: 1,
      to: 5,
    });
    expect(parseReference("ዮሐ. 3:16")).toMatchObject({
      book: "ዮሐ.",
      chapter: 3,
      from: 16,
      to: null,
    });
    expect(parseReference("1ኛ ቆሮንቶስ 13፡4–7")).toMatchObject({
      book: "1ኛ ቆሮንቶስ",
      chapter: 13,
      separator: "፡",
      from: 4,
      to: 7,
    });
    expect(parseReference("1 John 4:7 - 8")).toMatchObject({ book: "1 John", from: 7, to: 8 });
    expect(parseReference("  ሮሜ   8፥28  ")).toMatchObject({ book: "ሮሜ", chapter: 8, from: 28 });
  });

  it("reads a whole chapter, defaulting to ፥ for Amharic books", () => {
    expect(parseReference("መዝሙረ ዳዊት 23")).toEqual({
      book: "መዝሙረ ዳዊት",
      chapter: 23,
      separator: "፥",
      from: null,
      to: null,
    });
    expect(parseReference("Psalm 23")?.separator).toBe(":");
  });

  it("leaves references it can't read as plain labels", () => {
    for (const text of ["ሮሜ 5፥1, 3", "ኢሳ 52፥13–53፥12", "ሮሜ 5፥5-1", "5:1", "", "የስብከቱ መግቢያ"])
      expect(parseReference(text), text).toBeNull();
  });

  it("formats single verses, ranges and chapters", () => {
    const ref = { book: "ሮሜ", chapter: 5, separator: "፥" };
    expect(formatReference(ref, 1, 3)).toBe("ሮሜ 5፥1-3");
    expect(formatReference(ref, 3)).toBe("ሮሜ 5፥3");
    expect(formatReference(ref, 3, 3)).toBe("ሮሜ 5፥3");
    expect(formatReference(ref, null)).toBe("ሮሜ 5");
    expect(verseCount(parseReference("ሮሜ 5፥1-5"))).toBe(5);
    expect(verseCount(parseReference("ሮሜ 5፥1"))).toBe(1);
    expect(verseCount(parseReference("ሮሜ 5"))).toBeNull();
  });
});

describe("Ethiopic numerals", () => {
  it("converts ፩–፻ forms", () => {
    expect(ethiopicNumber("፩")).toBe(1);
    expect(ethiopicNumber("፲፭")).toBe(15);
    expect(ethiopicNumber("፺፱")).toBe(99);
    expect(ethiopicNumber("፻፸፮")).toBe(176);
    expect(ethiopicNumber("፻")).toBe(100);
    expect(ethiopicNumber("x")).toBeNull();
  });
});

describe("splitting pasted passages", () => {
  it.each([
    ["1 … on separate lines", `1 ${A}\n2 ${B}\n3 ${C}`],
    ["1. …", `1. ${A}\n2. ${B}\n3. ${C}`],
    ["[1] …", `[1] ${A}\n[2] ${B}\n[3] ${C}`],
    ["1) …", `1) ${A}\n2) ${B}\n3) ${C}`],
    ["one paragraph", `1 ${A} 2 ${B} 3 ${C}`],
    ["numbers stuck to the text", `1${A} 2${B} 3${C}`],
    ["superscript numbers", `¹ ${A} ² ${B} ³ ${C}`],
    ["Ethiopic numerals", `፩ ${A}\n፪ ${B}\n፫ ${C}`],
    ["Windows line breaks and extra spaces", `1  ${A}\r\n\r\n2 ${B}\r\n3 ${C}  `],
  ])("splits %s into numbered verses", (_label, text) => {
    const result = splitPassage("ሮሜ 5፥1-3", text);
    expect(numbers(result)).toEqual([1, 2, 3]);
    expect(texts(result)).toEqual([A, B, C]);
    expect(refs(result)).toEqual(["ሮሜ 5፥1", "ሮሜ 5፥2", "ሮሜ 5፥3"]);
    expect(result.mismatch).toBeNull();
  });

  it("joins a verse's own line breaks into one line", () => {
    const result = splitPassage("ሮሜ 5፥1-2", `1 ${A}\nይቀጥላል\n2 ${B}`);
    expect(texts(result)).toEqual([`${A} ይቀጥላል`, B]);
  });

  it("keeps ordinary numbers in the text (only consecutive numbers are verse numbers)", () => {
    const result = splitPassage("ሮሜ 5፥1-2", `1 ለ 40 ቀን ጸለዩ። 2 ከ 3ኛው ቀን በኋላ 12 ሰዎች መጡ።`);
    expect(numbers(result)).toEqual([1, 2]);
    expect(texts(result)).toEqual(["ለ 40 ቀን ጸለዩ።", "ከ 3ኛው ቀን በኋላ 12 ሰዎች መጡ።"]);
  });

  it("doesn't split at '1ኛ' book names or chapter:verse references inside the text", () => {
    const result = splitPassage("ሮሜ 5፥1-2", `1 በ1ኛ ቆሮንቶስ 13፥4 እንደ ተጻፈ። 2 ${B}`);
    expect(numbers(result)).toEqual([1, 2]);
    expect(texts(result)[0]).toBe("በ1ኛ ቆሮንቶስ 13፥4 እንደ ተጻፈ።");
  });

  it("uses the numbers in the text even when they start later than the reference says", () => {
    const result = splitPassage("ሮሜ 5፥1-3", `3 ${A}\n4 ${B}\n5 ${C}`);
    expect(numbers(result)).toEqual([3, 4, 5]);
    expect(refs(result)).toEqual(["ሮሜ 5፥3", "ሮሜ 5፥4", "ሮሜ 5፥5"]);
    expect(result.mismatch).toEqual({ first: 3, last: 5 });
  });

  it("numbers verses of a whole-chapter reference", () => {
    const result = splitPassage("መዝሙረ ዳዊት 23", `1 ${A}\n2 ${B}`);
    expect(refs(result)).toEqual(["መዝሙረ ዳዊት 23፥1", "መዝሙረ ዳዊት 23፥2"]);
    expect(result.mismatch).toBeNull();
  });

  it("splits verses picked out of order when each starts its own line", () => {
    const result = splitPassage("ሮሜ 5፥1, 3", `1 ${A}\n3 ${C}`);
    // The reference can't be split, so each verse keeps it as typed.
    expect(result.verses).toEqual([
      { number: 1, reference: "ሮሜ 5፥1, 3", text: A },
      { number: 3, reference: "ሮሜ 5፥1, 3", text: C },
    ]);
    // In running text, numbers with gaps are treated as ordinary words.
    expect(splitPassage("ሮሜ 5፥1, 3", `ከ 1 እስከ 3 ቀን ${A}`).verses).toHaveLength(1);
  });

  it("doesn't take a lone leading number as a verse number without a matching reference", () => {
    expect(splitPassage("", `3 ሰዎች መጡ።`).verses).toEqual([
      { number: null, reference: "", text: "3 ሰዎች መጡ።" },
    ]);
  });

  it("keeps text before the first verse number as its own entry", () => {
    const result = splitPassage("ሮሜ 5፥1-2", `የሮሜ መልእክት\n1 ${A}\n2 ${B}`);
    expect(numbers(result)).toEqual([null, 1, 2]);
    expect(result.verses[0]).toEqual({ number: null, reference: "ሮሜ 5፥1-2", text: "የሮሜ መልእክት" });
  });

  it("strips the number of a single pasted verse when it matches the reference", () => {
    const result = splitPassage("ዮሐ. 3:16", `16 ${A}`);
    expect(result.verses).toEqual([{ number: 16, reference: "ዮሐ. 3:16", text: A }]);
    // A different leading number is text, not a verse number.
    expect(splitPassage("ዮሐ. 3:16", `40 ቀን ${A}`).verses[0]!.text).toBe(`40 ቀን ${A}`);
  });

  it("splits by line when there are no numbers but the lines match the range", () => {
    const result = splitPassage("ሮሜ 5፥1-3", `${A}\n${B}\n\n${C}`);
    expect(numbers(result)).toEqual([1, 2, 3]);
    expect(texts(result)).toEqual([A, B, C]);
  });

  it("keeps unnumbered text as one entry otherwise", () => {
    expect(splitPassage("ሮሜ 5፥1-5", `${A}\n${B}`).verses).toEqual([
      { number: null, reference: "ሮሜ 5፥1-5", text: `${A} ${B}` },
    ]);
    expect(splitPassage("ሮሜ 8፥28", A).verses).toEqual([
      { number: 28, reference: "ሮሜ 8፥28", text: A },
    ]);
    expect(splitPassage("", A).verses).toEqual([{ number: null, reference: "", text: A }]);
  });

  it("returns nothing for empty text", () => {
    expect(splitPassage("ሮሜ 5፥1", "  \n ").verses).toEqual([]);
  });

  it("handles long passages (20+ verses) in one paste", () => {
    const text = Array.from({ length: 24 }, (_, i) => `${i + 1} ቁጥር ${i + 1} ጽሑፍ።`).join(" ");
    const result = splitPassage("ዮሐንስ 15፥1-24", text);
    expect(numbers(result)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(result.verses[23]).toEqual({ number: 24, reference: "ዮሐንስ 15፥24", text: "ቁጥር 24 ጽሑፍ።" });
  });
});
