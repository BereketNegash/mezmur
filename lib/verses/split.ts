/**
 * Splits a pasted or typed passage into separate verses (Sermon verses, step 1).
 *
 * Verse numbers are recognised as "1 …", "1. …", "1) …", "[1] …", superscripts ("¹ …"),
 * Ethiopic numerals ("፩ …") and numbers stuck to the text ("1በመጀመሪያ"), whether each verse
 * starts a new line or they run on in one paragraph. To avoid splitting at ordinary numbers
 * in the text ("40 ቀን"), only a run of consecutive numbers (n, n+1, n+2 …) counts as verse
 * numbers. Text is never changed apart from tidying spaces and line breaks.
 */
import { formatReference, parseReference, verseCount, type ParsedReference } from "./reference";

export interface SplitVerse {
  /** Verse number shown on the slide, or null when unknown. */
  number: number | null;
  /** This verse's own reference ("ሮሜ 5፥3"), or the passage reference as typed. */
  reference: string;
  text: string;
}

export interface SplitResult {
  verses: SplitVerse[];
  /** The verse numbers in the text don't match the range in the reference. */
  mismatch: { first: number; last: number } | null;
}

const SUPERSCRIPTS: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
};

/** Ethiopic numerals up to 999: ፩–፱ (1–9), ፲–፺ (10–90), ፻ (100). */
export function ethiopicNumber(s: string): number | null {
  let total = 0;
  let pending = 0;
  for (const ch of s) {
    const code = ch.codePointAt(0)!;
    if (code >= 0x1369 && code <= 0x1371) pending += code - 0x1368;
    else if (code >= 0x1372 && code <= 0x137a) pending += (code - 0x1371) * 10;
    else if (code === 0x137b) {
      total += (pending || 1) * 100;
      pending = 0;
    } else return null;
  }
  const value = total + pending;
  return value > 0 ? value : null;
}

interface Marker {
  value: number;
  start: number;
  end: number;
  /** Clear verse-number shapes ("[1]", "1.", or at the start of a line). */
  strong: boolean;
}

// A number that starts a verse: at the start, after a space, or after sentence punctuation.
// Then [n] | n. | n) | n followed by a space or straight by a letter — but never by ":" "፥"
// or another digit (so "5፥3" or "1.5" inside the text are not verse numbers), and not by the
// ordinal "ኛ" ("3ኛው ቀን", "1ኛ ቆሮንቶስ").
const MARKER =
  /(?<=^|[\s።፣፤፦"“”'‘’«»()])(?:\[(\d{1,3}|[፩-፻]{1,4})\]|(\d{1,3}|[፩-፻]{1,4})(?:([.)])(?=\s)|(?=\s|(?!ኛ)[\p{L}\p{M}"“‘'«])))/gu;

function findMarkers(text: string): Marker[] {
  const markers: Marker[] = [];
  for (const m of text.matchAll(MARKER)) {
    const raw = m[1] ?? m[2]!;
    const value = /^\d+$/.test(raw) ? Number(raw) : ethiopicNumber(raw);
    if (!value || value > 999) continue;
    const start = m.index;
    const lineStart = start === 0 || text[start - 1] === "\n";
    markers.push({
      value,
      start,
      end: start + m[0].length,
      strong: m[1] !== undefined || m[3] !== undefined || lineStart,
    });
  }
  return markers;
}

/** The best run of consecutive verse numbers (longest; then most clearly marked). */
function bestChain(markers: Marker[], expectedStart: number | null): Marker[] {
  const len: number[] = [];
  const strong: number[] = [];
  const prev: number[] = [];
  markers.forEach((m, i) => {
    len[i] = 1;
    strong[i] = m.strong ? 1 : 0;
    prev[i] = -1;
    for (let j = 0; j < i; j++) {
      if (markers[j]!.value !== m.value - 1) continue;
      const l = len[j]! + 1;
      const s = strong[j]! + (m.strong ? 1 : 0);
      if (l > len[i]! || (l === len[i]! && s > strong[i]!)) {
        len[i] = l;
        strong[i] = s;
        prev[i] = j;
      }
    }
  });
  let best = -1;
  const startOf = (i: number) => {
    let k = i;
    while (prev[k]! >= 0) k = prev[k]!;
    return markers[k]!;
  };
  for (let i = 0; i < markers.length; i++) {
    if (best < 0) {
      best = i;
      continue;
    }
    const better =
      len[i]! > len[best]! ||
      (len[i] === len[best] && strong[i]! > strong[best]!) ||
      (len[i] === len[best] &&
        strong[i] === strong[best] &&
        expectedStart !== null &&
        startOf(i).value === expectedStart &&
        startOf(best).value !== expectedStart);
    if (better) best = i;
  }
  const chain: Marker[] = [];
  for (let k = best; k >= 0; k = prev[k]!) chain.unshift(markers[k]!);
  return chain;
}

/**
 * Verses picked out of order ("ሮሜ 5፥1, 3"): clearly marked numbers ("[n]", "n.", or at the
 * start of a line) that only increase also count, even with gaps.
 */
function increasingStrongChain(markers: Marker[]): Marker[] {
  const chain: Marker[] = [];
  for (const m of markers) {
    if (!m.strong) continue;
    if (chain.length && m.value <= chain.at(-1)!.value) return [];
    chain.push(m);
  }
  return chain;
}

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();

function referenceFor(ref: ParsedReference | null, typed: string, n: number | null): string {
  if (!ref) return typed;
  if (n === null) return formatReference(ref, ref.from, ref.to);
  return formatReference(ref, n);
}

/** Splits `text` into verses, using `reference` ("ሮሜ 5፥1-5") to label and check them. */
export function splitPassage(reference: string, text: string): SplitResult {
  const typed = reference.normalize("NFC").replace(/\s+/g, " ").trim();
  const ref = parseReference(typed);
  const clean = text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[    ]/g, " ")
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => SUPERSCRIPTS[c]!)
    .trim();
  if (!clean) return { verses: [], mismatch: null };

  const markers = findMarkers(clean);
  let chain = markers.length ? bestChain(markers, ref?.from ?? null) : [];
  if (chain.length < 2) {
    const gaps = increasingStrongChain(markers);
    if (gaps.length >= 2) chain = gaps;
  }
  const single = chain.length === 1 ? chain[0]! : null;
  // One number only counts when it starts the text and is the verse the reference names.
  const usable =
    chain.length >= 2 ||
    (single !== null && single.start === 0 && ref?.from != null && single.value === ref.from);

  if (usable) {
    const verses: SplitVerse[] = [];
    const lead = collapse(clean.slice(0, chain[0]!.start));
    if (lead) verses.push({ number: null, reference: referenceFor(ref, typed, null), text: lead });
    chain.forEach((m, i) => {
      const body = collapse(clean.slice(m.end, chain[i + 1]?.start ?? clean.length));
      if (body)
        verses.push({ number: m.value, reference: referenceFor(ref, typed, m.value), text: body });
    });
    const first = chain[0]!.value;
    const last = chain.at(-1)!.value;
    const expectedLast = ref?.to ?? ref?.from ?? null;
    const mismatch =
      ref?.from != null && (first !== ref.from || (expectedLast !== null && last !== expectedLast))
        ? { first, last }
        : null;
    return { verses, mismatch };
  }

  // No verse numbers: one verse per line when the lines match the reference's range…
  const lines = clean.split("\n").map(collapse).filter(Boolean);
  const count = verseCount(ref);
  if (ref?.from != null && count !== null && count > 1 && lines.length === count) {
    return {
      verses: lines.map((line, i) => ({
        number: ref.from! + i,
        reference: referenceFor(ref, typed, ref.from! + i),
        text: line,
      })),
      mismatch: null,
    };
  }
  // …otherwise the whole passage is one entry.
  const number = ref?.from != null && ref.to === null ? ref.from : null;
  return {
    verses: [{ number, reference: referenceFor(ref, typed, number), text: collapse(clean) }],
    mismatch: null,
  };
}
