import { describe, expect, it } from "vitest";

import {
  balanceLines,
  buildSlides,
  DEFAULT_SLIDE_SETTINGS,
  graphemeLength,
  lineWeight,
  splitIntoChunks,
  type SlideSection,
} from "@/lib/slides/engine";

const lines = (n: number, prefix = "line") =>
  Array.from({ length: n }, (_, i) => `${prefix} ${i + 1}`);
const sizes = (groups: string[][]) => groups.map((g) => g.length);
const settings = (maxLinesPerSlide: number, maxCharsPerLine = 0) => ({
  maxLinesPerSlide,
  maxCharsPerLine,
});

const section = (
  id: string,
  lyrics: string,
  type: SlideSection["type"] = "verse",
  number: number | null = 1,
): SlideSection => ({
  id,
  type,
  number,
  lyrics,
});

describe("graphemes", () => {
  it("counts Ethiopic syllables and combined characters as one", () => {
    expect(graphemeLength("ሰላም")).toBe(3);
    expect(graphemeLength("Café")).toBe(4);
    expect(graphemeLength("ቍ፣ ኵ")).toBe(4);
  });

  it("weighs long lines as several lines", () => {
    expect(lineWeight("short", 42)).toBe(1);
    expect(lineWeight("x".repeat(85), 42)).toBe(3);
    expect(lineWeight("x".repeat(500), 0)).toBe(1);
  });
});

describe("chunking", () => {
  it("splits at --- markers and blank lines, keeping text exactly", () => {
    expect(splitIntoChunks("ሀ፣ ለ።\nመ\n---\nሠ\n\n\nረ  \r\nሰ")).toEqual([
      ["ሀ፣ ለ።", "መ"],
      ["ሠ"],
      ["ረ", "ሰ"],
    ]);
  });

  it("ignores leading, trailing and repeated markers", () => {
    expect(splitIntoChunks("---\n\n a\n---\n---\nb\n---")).toEqual([[" a"], ["b"]]);
    expect(splitIntoChunks("")).toEqual([]);
    expect(splitIntoChunks("\n---\n")).toEqual([]);
  });
});

describe("balancing", () => {
  it("keeps short sections on one slide", () => {
    expect(sizes(balanceLines(lines(4), settings(4)))).toEqual([4]);
    expect(sizes(balanceLines(lines(1), settings(4)))).toEqual([1]);
  });

  it.each([
    [5, 4, [3, 2]],
    [6, 4, [3, 3]],
    [7, 4, [4, 3]],
    [8, 4, [4, 4]],
    [9, 4, [3, 3, 3]],
    [10, 4, [4, 3, 3]],
    [13, 4, [4, 3, 3, 3]],
    [3, 2, [2, 1]],
    [7, 1, [1, 1, 1, 1, 1, 1, 1]],
  ])("%i lines, max %i → %j (never a lonely last line)", (count, max, expected) => {
    const groups = balanceLines(lines(count), settings(max));
    expect(sizes(groups)).toEqual(expected);
    expect(groups.flat()).toEqual(lines(count));
  });

  it("gives a very long single line its own slide, without cutting it", () => {
    const long = "ሀ".repeat(200);
    const groups = balanceLines(["a", "b", long, "c"], settings(2, 42));
    expect(groups).toEqual([["a", "b"], [long], ["c"]]);
  });

  it("a single very long line stays whole", () => {
    const long = "ኢየሱስ ጌታ ነው ".repeat(40).trim();
    expect(balanceLines([long], settings(4, 42))).toEqual([[long]]);
  });

  it("counts long lines as several when balancing", () => {
    const long = "x".repeat(84); // weight 2
    expect(sizes(balanceLines([long, long, "a", "b"], settings(4, 42)))).toEqual([2, 2]);
  });
});

describe("buildSlides", () => {
  const v1 = section("v1", "ሠላም ለዓለም ይሁን፣\nፀጋው በዝቶልናል።");
  const chorus = section("c", "ሃሌ ሉያ\nኃይሉ ታላቅ ነው\nዘምሩ\nእልል በሉ\nአሜን", "chorus", null);
  const v2 = section("v2", "ሁለተኛ ቁጥር\n---\nከምልክቱ በኋላ", "verse", 2);

  it("builds slides in section order without an arrangement", () => {
    const slides = buildSlides([v1, chorus, v2], null);
    expect(slides.map((s) => [s.sectionId, s.part, s.partCount, s.lines.length])).toEqual([
      ["v1", 0, 1, 2],
      ["c", 0, 2, 3],
      ["c", 1, 2, 2],
      ["v2", 0, 2, 1],
      ["v2", 1, 2, 1],
    ]);
  });

  it("expands repeated choruses with unique slide ids", () => {
    const slides = buildSlides([v1, chorus, v2], ["v1", "c", "v2", "c", "c"]);
    const chorusSlides = slides.filter((s) => s.sectionId === "c");
    expect(chorusSlides).toHaveLength(6);
    expect(new Set(slides.map((s) => s.id)).size).toBe(slides.length);
    expect(slides.map((s) => s.occurrence)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it("preserves Ethiopic punctuation and the original text exactly", () => {
    const slides = buildSlides([v1], null);
    expect(slides[0]!.lines).toEqual(["ሠላም ለዓለም ይሁን፣", "ፀጋው በዝቶልናል።"]);
  });

  it("skips empty sections and ignores unknown arrangement ids", () => {
    const empty = section("e", "  \n---\n");
    expect(buildSlides([empty, v1], ["missing", "e", "v1"]).map((s) => s.sectionId)).toEqual([
      "v1",
    ]);
  });

  it("uses default settings of 4 lines", () => {
    expect(DEFAULT_SLIDE_SETTINGS.maxLinesPerSlide).toBe(4);
    const long = section("l", lines(9).join("\n"));
    expect(buildSlides([long], null).map((s) => s.lines.length)).toEqual([3, 3, 3]);
  });

  it("carries the section label for custom sections", () => {
    const custom = { ...section("x", "text", "custom", null), label: " Ending " };
    expect(buildSlides([custom], null)[0]!.sectionLabel).toBe("Ending");
  });
});
