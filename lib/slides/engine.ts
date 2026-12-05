/**
 * Lyrics → slides engine (Spec §9.5). Pure and framework-independent.
 *
 *  - One section produces one or more slides; long sections are split only at line breaks,
 *    balancing lines across the slides (5 lines, max 4 → 3 + 2, never 4 + 1).
 *  - A line containing only "---" (or a blank line) inside a section forces a slide break.
 *  - Text is never changed: no splitting mid-line, mid-word or mid-grapheme. Lines longer
 *    than `maxCharsPerLine` count as several lines when balancing (the display wraps them
 *    at spaces and auto-fits the font), but they are never cut.
 *  - The arrangement (singing order) is expanded with repeats; every occurrence gets its
 *    own slide ids so a repeated chorus can be navigated normally.
 */
import { expandArrangement } from "@/lib/songs/arrangement";
import type { SectionType } from "@/lib/songs/sections";

export interface SlideSection {
  id: string;
  type: SectionType;
  number: number | null;
  label?: string | null;
  lyrics: string;
}

export interface SlideSettings {
  /** Maximum (weighted) lines on one slide. */
  maxLinesPerSlide: number;
  /** Lines longer than this (in graphemes) weigh more when balancing. 0 = ignore length. */
  maxCharsPerLine: number;
}

export const DEFAULT_SLIDE_SETTINGS: SlideSettings = { maxLinesPerSlide: 4, maxCharsPerLine: 42 };

export interface Slide {
  /** Stable id: `${occurrence}:${sectionId}:${part}`. */
  id: string;
  sectionId: string;
  /** Position of this section occurrence in the singing order (0-based). */
  occurrence: number;
  sectionType: SectionType;
  sectionNumber: number | null;
  sectionLabel: string | null;
  /** 0-based part within the section occurrence, and how many parts it has. */
  part: number;
  partCount: number;
  lines: string[];
}

const MARKER = /^\s*---\s*$/;

let segmenter: Intl.Segmenter | undefined;

/** Length in user-perceived characters (an Ethiopic syllable or "é" counts as one). */
export function graphemeLength(text: string): number {
  segmenter ??= new Intl.Segmenter(undefined, { granularity: "grapheme" });
  let count = 0;
  for (const _ of segmenter.segment(text)) count += 1;
  return count;
}

/** Splits lyrics into chunks at "---" markers and blank lines. Lines keep their text. */
export function splitIntoChunks(lyrics: string): string[][] {
  const chunks: string[][] = [];
  let current: string[] = [];
  for (const raw of lyrics.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.replace(/\s+$/u, "");
    if (line.trim() === "" || MARKER.test(line)) {
      if (current.length) chunks.push(current);
      current = [];
    } else {
      current.push(line);
    }
  }
  if (current.length) chunks.push(current);
  return chunks;
}

export function lineWeight(line: string, maxCharsPerLine: number): number {
  if (maxCharsPerLine <= 0) return 1;
  return Math.max(1, Math.ceil(graphemeLength(line.trim()) / maxCharsPerLine));
}

/** Greedy packing where a group may exceed `limit` only if it holds a single line. */
function pack(weights: number[], limit: number): number[][] {
  const groups: number[][] = [];
  let group: number[] = [];
  let sum = 0;
  weights.forEach((w, i) => {
    if (group.length > 0 && sum + w > limit) {
      groups.push(group);
      group = [];
      sum = 0;
    }
    group.push(i);
    sum += w;
  });
  if (group.length) groups.push(group);
  return groups;
}

interface Plan {
  groups: number[][];
  max: number;
  min: number;
}

/**
 * Best split of lines i..n-1 into exactly `count` consecutive groups: smallest heaviest
 * group, then largest lightest group (balance), then earlier groups fuller (ties).
 * A group may exceed `limit` only if it is a single (very long) line.
 */
function plan(weights: number[], count: number, limit: number): Plan | null {
  const n = weights.length;
  const prefix = [0];
  for (const w of weights) prefix.push(prefix[prefix.length - 1]! + w);
  const memo = new Map<string, Plan | null>();

  const solve = (start: number, groupsLeft: number): Plan | null => {
    const key = `${start}:${groupsLeft}`;
    if (memo.has(key)) return memo.get(key)!;
    let best: Plan | null = null;
    if (groupsLeft === 1) {
      const weight = prefix[n]! - prefix[start]!;
      if (n - start === 1 || weight <= limit) {
        best = { groups: [range(start, n)], max: weight, min: weight };
      }
    } else {
      // Larger first groups are tried first, so equal plans keep the fuller start.
      for (let end = n - (groupsLeft - 1); end > start; end -= 1) {
        const weight = prefix[end]! - prefix[start]!;
        if (end - start > 1 && weight > limit) continue;
        const rest = solve(end, groupsLeft - 1);
        if (!rest) continue;
        const max = Math.max(weight, rest.max);
        const min = Math.min(weight, rest.min);
        if (!best || max < best.max || (max === best.max && min > best.min)) {
          best = { groups: [range(start, end), ...rest.groups], max, min };
        }
      }
    }
    memo.set(key, best);
    return best;
  };

  return solve(0, count);
}

const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);

/**
 * Splits one chunk of lines into balanced slides: the fewest slides that respect the
 * limit, as evenly filled as possible (5 lines, max 4 → 3 + 2; 10 → 4 + 3 + 3).
 */
export function balanceLines(
  lines: string[],
  settings: SlideSettings = DEFAULT_SLIDE_SETTINGS,
): string[][] {
  if (lines.length === 0) return [];
  const max = Math.max(1, settings.maxLinesPerSlide);
  const weights = lines.map((l) => lineWeight(l, settings.maxCharsPerLine));
  return balanceWeights(weights, max).map((g) => g.map((i) => lines[i]!));
}

/**
 * Groups consecutive items (given by weight) into the fewest groups whose weights stay
 * within `limit`, as evenly filled as possible. An item heavier than `limit` gets a group
 * of its own. Returns item indexes. Used for lyric lines and for sermon verses.
 */
export function balanceWeights(weights: number[], limit: number): number[][] {
  if (weights.length === 0) return [];
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= limit) return [range(0, weights.length)];
  // Greedy packing gives the minimum number of groups; then balance within that count.
  const fewest = pack(weights, limit);
  return plan(weights, fewest.length, limit)?.groups ?? fewest;
}

/** All slides of a song, in singing order. */
export function buildSlides(
  sections: SlideSection[],
  sequence: readonly string[] | null | undefined,
  settings: SlideSettings = DEFAULT_SLIDE_SETTINGS,
): Slide[] {
  const slides: Slide[] = [];
  expandArrangement(sections, sequence).forEach((section, occurrence) => {
    const parts = splitIntoChunks(section.lyrics).flatMap((chunk) => balanceLines(chunk, settings));
    parts.forEach((lines, part) => {
      slides.push({
        id: `${occurrence}:${section.id}:${part}`,
        sectionId: section.id,
        occurrence,
        sectionType: section.type,
        sectionNumber: section.number,
        sectionLabel: section.label?.trim() || null,
        part,
        partCount: parts.length,
        lines,
      });
    });
  });
  return slides;
}

/**
 * Slides for a free-text item (custom slide, announcement, scripture). Same splitting rules
 * as lyrics. Always at least one slide: an empty item shows the background only.
 */
export function buildTextSlides(
  id: string,
  text: string,
  settings: SlideSettings = DEFAULT_SLIDE_SETTINGS,
): Slide[] {
  const parts = splitIntoChunks(text).flatMap((chunk) => balanceLines(chunk, settings));
  const all = parts.length ? parts : [[]];
  return all.map((lines, part) => ({
    id: `0:${id}:${part}`,
    sectionId: id,
    occurrence: 0,
    sectionType: "custom",
    sectionNumber: null,
    sectionLabel: null,
    part,
    partCount: all.length,
    lines,
  }));
}
