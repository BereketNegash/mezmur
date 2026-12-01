/**
 * Paste-import (Spec §9.1): turns raw pasted lyrics into structured sections plus a
 * singing order. Pure and deterministic; the editor shows the result for confirmation
 * before anything is saved.
 *
 * Rules
 *  - Blank lines separate blocks. A line containing only "---" is a manual slide break and
 *    stays inside the section's lyrics.
 *  - A line that is only a label ("Verse 2", "[Chorus]", "አዝማች፦", "ቁጥር ፫", "Bridge x2")
 *    starts a new section of that type. A label with no lyrics after it repeats an earlier
 *    section of that type ("Chorus" on its own → sing the chorus again).
 *  - "1. text" / "፩. text" at the start of a block starts verse 1 with "text" as its first line.
 *  - Unlabelled blocks become verses. If the same unlabelled text appears again, it is
 *    treated as a repeat (and as the chorus, since that's almost always what it is).
 *  - Lyrics text is kept as typed (NFC, Unix line endings, trailing spaces removed).
 */
import type { SectionType } from "./sections";

export interface ParsedSection {
  type: SectionType;
  number: number | null;
  /** Custom label (only for "custom" sections, e.g. an unrecognised heading). */
  label: string | null;
  lyrics: string;
}

export interface PasteImportResult {
  sections: ParsedSection[];
  /** Singing order as indices into `sections`, with repeats. */
  order: number[];
}

const ETHIOPIC_DIGITS: Record<string, number> = {
  "፩": 1,
  "፪": 2,
  "፫": 3,
  "፬": 4,
  "፭": 5,
  "፮": 6,
  "፯": 7,
  "፰": 8,
  "፱": 9,
  "፲": 10,
  "፳": 20,
  "፴": 30,
  "፵": 40,
  "፶": 50,
  "፷": 60,
  "፸": 70,
  "፹": 80,
  "፺": 90,
};

/** Parses "3", "፫", "፲፪" (12). Returns null for anything else. */
export function parseNumber(text: string | undefined): number | null {
  if (!text) return null;
  if (/^\d{1,2}$/.test(text)) return Number(text);
  if (!/^[፩-፺]+$/u.test(text)) return null;
  let total = 0;
  for (const char of text) total += ETHIOPIC_DIGITS[char] ?? 0;
  return total > 0 && total < 100 ? total : null;
}

const NUMBER = String.raw`(\d{1,2}|[፩-፺]{1,2})`;
const REPEAT = String.raw`(?:\s*[(\[]?\s*(?:[x×*]\s*(\d)|(\d)\s*[x×]|(\d|[፪-፱])\s*ጊዜ)\s*[)\]]?)?`;

const LABELS: { type: SectionType; pattern: string }[] = [
  { type: "pre_chorus", pattern: String.raw`pre[\s-]?chorus|ቅድመ\s*አዝማች` },
  { type: "chorus", pattern: String.raw`chorus|ch|አዝማች|አዝማቹ|አዝ` },
  { type: "refrain", pattern: String.raw`refrain` },
  { type: "verse", pattern: String.raw`verse|vs|v|ቁጥር|ስንኝ|ክፍል` },
  { type: "bridge", pattern: String.raw`bridge|ድልድይ|መሸጋገሪያ` },
  { type: "intro", pattern: String.raw`intro(?:duction)?|መግቢያ` },
  { type: "outro", pattern: String.raw`outro|ending|coda|መዝጊያ|ማሳረጊያ` },
  { type: "tag", pattern: String.raw`tag` },
];

const LABEL_RE = new RegExp(
  String.raw`^[\[(]?\s*(${LABELS.map((l) => l.pattern).join("|")})\.?\s*${NUMBER}?\s*[\])]?\s*[:፦፡\-–]?${REPEAT}\s*$`,
  "iu",
);
const NUMBERED_LINE_RE = new RegExp(String.raw`^${NUMBER}[.)]\s+(\S.*)$`, "u");
// "Chorus: first line…" / "አዝማች፦ first line…" — label and lyrics on the same line.
const INLINE_LABEL_RE = new RegExp(
  String.raw`^(${LABELS.map((l) => l.pattern).join("|")})\.?\s*${NUMBER}?\s*[:፦]\s*(\S.*)$`,
  "iu",
);

function labelType(word: string): SectionType {
  return LABELS.find((l) => new RegExp(String.raw`^(?:${l.pattern})$`, "iu").test(word))!.type;
}

interface Label {
  type: SectionType;
  number: number | null;
  repeat: number;
}

/** Recognises a label line. Exported for tests. */
export function parseLabel(line: string): Label | null {
  const match = line.trim().match(LABEL_RE);
  if (!match) return null;
  const type = labelType(match[1]!);
  const repeatText = match[3] ?? match[4] ?? match[5];
  const repeat = repeatText ? (parseNumber(repeatText) ?? Number(repeatText)) : 1;
  return { type, number: parseNumber(match[2]), repeat: Math.min(Math.max(repeat, 1), 9) };
}

function cleanText(raw: string): string[] {
  return raw
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/^﻿/, "")
    .split("\n")
    .map((line) => line.replace(/[ \t ]+$/u, ""));
}

const textKey = (lyrics: string) => lyrics.replace(/\s+/g, " ").trim().toLowerCase();

export function parsePastedLyrics(raw: string): PasteImportResult {
  const lines = cleanText(raw);

  // 1. Group into blocks at blank lines, also splitting before any label line.
  const blocks: string[][] = [];
  let current: string[] = [];
  const flush = () => {
    if (current.length) blocks.push(current);
    current = [];
  };
  for (const line of lines) {
    if (line.trim() === "") {
      flush();
    } else if (parseLabel(line) && current.length > 0) {
      flush();
      current.push(line);
    } else {
      current.push(line);
    }
  }
  flush();

  // 2. Turn blocks into sections and an order.
  const sections: ParsedSection[] = [];
  const order: number[] = [];
  const byText = new Map<string, number>();
  const lastOfType = new Map<SectionType, number>();

  const addSection = (section: ParsedSection, repeat = 1) => {
    const key = textKey(section.lyrics);
    const existing = byText.get(key);
    if (existing !== undefined) {
      // Same lyrics again: a repeat. Unlabelled repeated verses are really the chorus.
      const prior = sections[existing]!;
      if (prior.type === "verse" && section.type === "verse") {
        prior.type = "chorus";
        prior.number = null;
      }
      for (let i = 0; i < repeat; i += 1) order.push(existing);
      return;
    }
    sections.push(section);
    const index = sections.length - 1;
    byText.set(key, index);
    lastOfType.set(section.type, index);
    for (let i = 0; i < repeat; i += 1) order.push(index);
  };

  for (const block of blocks) {
    const nonMarker = block.filter((l) => l.trim() !== "---");
    if (nonMarker.length === 0) continue; // a standalone "---" between blocks adds nothing

    const label = parseLabel(block[0]!);
    if (label) {
      const body = block.slice(1);
      const lyrics = body.join("\n").trim();
      if (!lyrics) {
        // Label on its own: repeat the most recent section of that type (if any).
        const target =
          label.number !== null
            ? sections.findIndex((s) => s.type === label.type && s.number === label.number)
            : (lastOfType.get(label.type) ?? -1);
        if (target >= 0) for (let i = 0; i < label.repeat; i += 1) order.push(target);
        continue;
      }
      addSection({ type: label.type, number: label.number, label: null, lyrics }, label.repeat);
      continue;
    }

    const inline = block[0]!.match(INLINE_LABEL_RE);
    if (inline) {
      const lyrics = [inline[3]!, ...block.slice(1)].join("\n").trim();
      addSection({
        type: labelType(inline[1]!),
        number: parseNumber(inline[2]),
        label: null,
        lyrics,
      });
      continue;
    }

    const numbered = block[0]!.match(NUMBERED_LINE_RE);
    if (numbered) {
      const lyrics = [numbered[2]!, ...block.slice(1)].join("\n").trim();
      addSection({ type: "verse", number: parseNumber(numbered[1]), label: null, lyrics });
      continue;
    }

    addSection({ type: "verse", number: null, label: null, lyrics: block.join("\n").trim() });
  }

  // 3. Number verses that weren't numbered explicitly, in order of appearance.
  const used = new Set(
    sections.filter((s) => s.type === "verse" && s.number !== null).map((s) => s.number),
  );
  let next = 1;
  for (const section of sections) {
    if (section.type !== "verse" || section.number !== null) continue;
    while (used.has(next)) next += 1;
    section.number = next;
    used.add(next);
  }

  return { sections, order };
}

/** True when the order is just each section once, in order (no custom arrangement needed). */
export function isPlainOrder(result: PasteImportResult): boolean {
  return (
    result.order.length === result.sections.length && result.order.every((index, i) => index === i)
  );
}
