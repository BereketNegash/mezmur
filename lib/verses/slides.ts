/**
 * Sermon verses → slides. Pure and framework-independent.
 *
 *  - Automatic: as many whole verses per slide as fit comfortably, using the fewest slides,
 *    evenly filled (like lyrics: 5 short verses where 4 fit → 3 + 2, never 4 + 1).
 *  - Fixed: the chosen number of verses (1–6) per slide.
 *  - A verse is cut only when it alone is too long for a slide; it is then split at the end
 *    of a sentence (or clause, or word) into evenly sized parts, each on its own slide.
 *  - A new passage (another book or chapter) starts a new slide.
 *  - The presenter's own changes are stored on each verse (`breakBefore`): "before" starts
 *    a new slide at that verse; "join" keeps it on the same slide as the verse before it,
 *    even when that makes the slide fuller than comfortable (the slide is then flagged).
 *  - Every slide carries its reference, built from its verses: "ሮሜ 5፥1-3".
 */
import { balanceWeights } from "@/lib/slides/engine";

import {
  numberWidthEm,
  textWidthEm,
  VERSE_GAP_LINES,
  wrappedLines,
  type VerseCapacity,
} from "./layout";
import { formatReference, parseReference, type ParsedReference } from "./reference";
import type { VerseItem } from "./schema";

export type SlideMode = "auto" | "fixed";

export interface VerseSlideOptions {
  mode: SlideMode;
  /** Verses per slide in fixed mode (1–6). */
  versesPerSlide: number;
  capacity: VerseCapacity;
}

export interface VerseSlidePiece {
  verseId: string;
  /** Shown as a small number before the text (only on the first part of a split verse). */
  number: number | null;
  text: string;
  /** 0-based part of a verse too long for one slide, and how many parts it has. */
  part: number;
  parts: number;
}

export interface VerseSlide {
  /** Stable id: `${first verse id}:${part}`. */
  id: string;
  /** "ሮሜ 5፥1-3" (empty when the verses have no reference). */
  reference: string;
  pieces: VerseSlidePiece[];
  /** Estimated height of the verses, in lines. */
  lines: number;
  /** Holds more than fits comfortably (only after manual changes or with a fixed count). */
  overfull: boolean;
}

type Verse = Pick<VerseItem, "id" | "reference" | "verseNumber" | "text" | "breakBefore">;

const tidy = (s: string) => s.normalize("NFC").replace(/\s+/gu, " ").trim();

function passageKey(parsed: ParsedReference | null, reference: string): string {
  return parsed ? `${parsed.book}\u0000${parsed.chapter}` : tidy(reference);
}

/** The verse numbers a verse covers: its own number, or the range its reference names. */
function verseRange(v: Pick<Verse, "verseNumber">, parsed: ParsedReference | null) {
  if (v.verseNumber !== null) return [v.verseNumber, v.verseNumber] as const;
  if (parsed && parsed.from !== null) return [parsed.from, parsed.to ?? parsed.from] as const;
  return null;
}

/** "1-3, 5" from ranges in slide order (consecutive ranges merge). */
function compress(ranges: (readonly [number, number])[]): string {
  const merged: [number, number][] = [];
  for (const [from, to] of ranges) {
    const last = merged[merged.length - 1];
    if (last && from >= last[0] && from <= last[1] + 1) last[1] = Math.max(last[1], to);
    else merged.push([from, to]);
  }
  return merged.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(", ");
}

/**
 * The reference shown on a slide: "ሮሜ 5፥1-3", "ሮሜ 5፥1-3, 5", "ሮሜ 5፥5; ዮሐ. 3:16".
 * References that can't be read are shown as typed.
 */
export function slideReference(verses: Pick<Verse, "reference" | "verseNumber">[]): string {
  const groups: {
    key: string;
    parsed: ParsedReference | null;
    raw: string;
    ranges: (readonly [number, number])[];
  }[] = [];
  for (const v of verses) {
    const raw = tidy(v.reference);
    if (!raw) continue;
    const parsed = parseReference(raw);
    const key = passageKey(parsed, raw);
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = { key, parsed, raw, ranges: [] };
      groups.push(group);
    }
    const range = verseRange(v, parsed);
    if (range) group.ranges.push(range);
  }
  return groups
    .map((g) => {
      if (!g.parsed) return g.raw;
      if (g.ranges.length === 0) return formatReference(g.parsed, null);
      return `${g.parsed.book} ${g.parsed.chapter}${g.parsed.separator}${compress(g.ranges)}`;
    })
    .join("; ");
}

/** Height of one verse on a slide, in lines. */
export function verseLines(v: Pick<Verse, "text" | "verseNumber">, capacity: VerseCapacity) {
  return wrappedLines(v.text, capacity.widthEm, numberWidthEm(v.verseNumber));
}

const SENTENCE_END = /(?<=[።?!፧.…])\s+/u;
const CLAUSE_END = /(?<=[፤፣,;፥:፦])\s+/u;

/**
 * Splits a verse too long for one slide into the fewest parts that fit, as even as
 * possible, cutting after a sentence where it can, else after a clause, else between words.
 */
export function splitLongVerse(
  text: string,
  number: number | null,
  capacity: VerseCapacity,
): string[] {
  const indent = numberWidthEm(number);
  const fits = (s: string, first: boolean) =>
    wrappedLines(s, capacity.widthEm, first ? indent : 0) <= capacity.lines;
  const words = (s: string) => s.split(/\s+/u).filter(Boolean);

  let pieces = tidy(text).split(SENTENCE_END);
  pieces = pieces.flatMap((p) => (fits(p, false) ? [p] : p.split(CLAUSE_END)));
  pieces = pieces.flatMap((p) => (fits(p, false) ? [p] : words(p)));

  // Fewest parts (greedy), then the most even split into that many parts.
  const greedy: string[] = [];
  let current = "";
  for (const piece of pieces) {
    const candidate = current ? `${current} ${piece}` : piece;
    if (!current || fits(candidate, greedy.length === 0)) current = candidate;
    else {
      greedy.push(current);
      current = piece;
    }
  }
  if (current) greedy.push(current);
  if (greedy.length <= 1 || pieces.length > 80) return greedy;

  const count = greedy.length;
  const join = (from: number, to: number) => pieces.slice(from, to).join(" ");
  const memo = new Map<string, { parts: string[]; max: number } | null>();
  const solve = (start: number, left: number): { parts: string[]; max: number } | null => {
    const key = `${start}:${left}`;
    if (memo.has(key)) return memo.get(key)!;
    let best: { parts: string[]; max: number } | null = null;
    const last = left === 1 ? pieces.length : pieces.length - (left - 1);
    for (let end = left === 1 ? pieces.length : start + 1; end <= last; end += 1) {
      const part = join(start, end);
      if (!fits(part, start === 0)) break;
      const rest = left === 1 ? { parts: [], max: 0 } : solve(end, left - 1);
      if (!rest) continue;
      const max = Math.max(textWidthEm(part), rest.max);
      if (!best || max < best.max) best = { parts: [part, ...rest.parts], max };
    }
    memo.set(key, best);
    return best;
  };
  return solve(0, count)?.parts ?? greedy;
}

/** All slides of a verse list, in order. */
export function buildVerseSlides(verses: Verse[], options: VerseSlideOptions): VerseSlide[] {
  const { capacity } = options;
  const info = verses.map((v) => {
    const parsed = parseReference(v.reference);
    return { v, lines: verseLines(v, capacity), key: passageKey(parsed, v.reference) };
  });
  const slides: VerseSlide[] = [];

  const emit = (indexes: number[]) => {
    const vs = indexes.map((i) => info[i]!);
    const lines = vs.reduce((sum, x) => sum + x.lines, 0) + VERSE_GAP_LINES * (vs.length - 1);
    slides.push({
      id: `${vs[0]!.v.id}:0`,
      reference: slideReference(vs.map((x) => x.v)),
      pieces: vs.map((x) => ({
        verseId: x.v.id,
        number: x.v.verseNumber,
        text: tidy(x.v.text),
        part: 0,
        parts: 1,
      })),
      lines: Math.round(lines * 100) / 100,
      overfull: lines > capacity.lines + 1e-6,
    });
  };

  const emitLong = (index: number) => {
    const { v } = info[index]!;
    const parts = splitLongVerse(v.text, v.verseNumber, capacity);
    const reference = slideReference([v]);
    parts.forEach((text, part) => {
      const lines = wrappedLines(
        text,
        capacity.widthEm,
        part === 0 ? numberWidthEm(v.verseNumber) : 0,
      );
      slides.push({
        id: `${v.id}:${part}`,
        reference,
        pieces: [
          {
            verseId: v.id,
            number: part === 0 ? v.verseNumber : null,
            text,
            part,
            parts: parts.length,
          },
        ],
        lines,
        overfull: lines > capacity.lines,
      });
    });
  };

  // Units: a verse plus the verses joined to it. They are never separated.
  const unitLines = (unit: number[]) =>
    unit.reduce((sum, i) => sum + info[i]!.lines, 0) + VERSE_GAP_LINES * (unit.length - 1);

  const emitUnits = (units: number[][]) => {
    if (options.mode === "fixed") {
      const per = Math.min(6, Math.max(1, Math.round(options.versesPerSlide)));
      let slide: number[] = [];
      for (const unit of units) {
        if (slide.length > 0 && slide.length + unit.length > per) {
          emit(slide);
          slide = [];
        }
        slide.push(...unit);
      }
      if (slide.length) emit(slide);
      return;
    }
    // Each unit also "pays" for the gap above it, so the slide limit gains one gap.
    const scale = (n: number) => Math.round(n * 1000);
    const weights = units.map((u) => scale(unitLines(u) + VERSE_GAP_LINES));
    const groups = balanceWeights(weights, scale(capacity.lines + VERSE_GAP_LINES));
    for (const group of groups) emit(group.flatMap((u) => units[u]!));
  };

  // Runs: a new one starts at a forced break or at a new passage (unless joined).
  const runs: number[][] = [];
  info.forEach((x, i) => {
    const prev = info[i - 1];
    const join = x.v.breakBefore === "join";
    if (!prev || x.v.breakBefore === "before" || (!join && x.key !== prev.key)) runs.push([i]);
    else runs[runs.length - 1]!.push(i);
  });

  for (const run of runs) {
    const units: number[][] = [];
    for (const i of run) {
      if (units.length > 0 && info[i]!.v.breakBefore === "join") units[units.length - 1]!.push(i);
      else units.push([i]);
    }
    let segment: number[][] = [];
    for (const unit of units) {
      if (unit.length === 1 && info[unit[0]!]!.lines > capacity.lines) {
        if (segment.length) emitUnits(segment);
        segment = [];
        emitLong(unit[0]!);
      } else {
        segment.push(unit);
      }
    }
    if (segment.length) emitUnits(segment);
  }
  return slides;
}

export type MoveDirection = "previous" | "next";

const isSplit = (slide: VerseSlide | undefined) => Boolean(slide?.pieces.some((p) => p.parts > 1));

function locate(slides: VerseSlide[], verseId: string) {
  const index = slides.findIndex((s) => s.pieces.some((p) => p.verseId === verseId));
  return index < 0 ? null : { index, slide: slides[index]! };
}

/**
 * Whether a verse can move to the previous/next slide: it must be the first (previous) or
 * last (next) verse of its slide, and neither slide may hold a verse split over slides.
 */
export function canMoveVerse(
  slides: VerseSlide[],
  verseId: string,
  direction: MoveDirection,
): boolean {
  const found = locate(slides, verseId);
  if (!found || isSplit(found.slide)) return false;
  const { index, slide } = found;
  if (direction === "previous") {
    return index > 0 && slide.pieces[0]!.verseId === verseId && !isSplit(slides[index - 1]);
  }
  if (slide.pieces[slide.pieces.length - 1]!.verseId !== verseId) return false;
  return index + 1 < slides.length ? !isSplit(slides[index + 1]) : slide.pieces.length > 1;
}

/**
 * Moves a verse to the previous or next slide by fixing the layout of the slides involved:
 * their first verse starts a slide ("before"), the others stay with it ("join"), and the
 * slide after them keeps its start. Every other slide stays automatic.
 */
export function moveVerse<T extends Verse>(
  verses: T[],
  slides: VerseSlide[],
  verseId: string,
  direction: MoveDirection,
): T[] {
  if (!canMoveVerse(slides, verseId, direction)) return verses;
  const { index } = locate(slides, verseId)!;
  const groups = slides.map((s) => [...new Set(s.pieces.map((p) => p.verseId))]);
  let first: number;
  let last: number;
  if (direction === "previous") {
    groups[index - 1]!.push(verseId);
    groups[index]!.shift();
    [first, last] = [index - 1, index];
  } else {
    groups[index]!.pop();
    if (index + 1 < groups.length) groups[index + 1]!.unshift(verseId);
    else groups.push([verseId]);
    [first, last] = [index, index + 1];
  }
  const breaks = new Map<string, Verse["breakBefore"]>();
  for (const group of groups.slice(first, last + 1)) {
    group.forEach((id, i) => breaks.set(id, i === 0 ? "before" : "join"));
  }
  const after = groups.slice(last + 1).find((g) => g.length > 0)?.[0];
  if (after) breaks.set(after, "before");
  return verses.map((v) => {
    const b = breaks.get(v.id);
    return b && b !== v.breakBefore ? { ...v, breakBefore: b } : v;
  });
}

/** True when the presenter changed where slides start. */
export const hasManualLayout = (verses: Pick<Verse, "breakBefore">[]) =>
  verses.some((v) => v.breakBefore !== "auto");

/** Back to the automatic layout. */
export const resetLayout = <T extends Verse>(verses: T[]): T[] =>
  verses.map((v) => (v.breakBefore === "auto" ? v : { ...v, breakBefore: "auto" }));

/**
 * Removes a verse from the list. If it started a slide the presenter arranged, the verse
 * after it starts that slide instead (so two slides don't merge).
 */
export function removeVerseAt<T extends Verse>(verses: T[], index: number): T[] {
  const removed = verses[index];
  if (!removed) return verses;
  const next = verses[index + 1];
  const result = verses.filter((_, i) => i !== index);
  if (next && removed.breakBefore === "before" && next.breakBefore === "join") {
    result[index] = { ...next, breakBefore: "before" };
  }
  return result;
}

/** Moves a verse within the list; at its new place it follows the automatic layout. */
export function reorderVerse<T extends Verse>(verses: T[], from: number, to: number): T[] {
  const moving = verses[from];
  if (!moving || from === to || to < 0 || to >= verses.length) return verses;
  const rest = removeVerseAt(verses, from);
  rest.splice(to, 0, moving.breakBefore === "auto" ? moving : { ...moving, breakBefore: "auto" });
  return rest;
}
