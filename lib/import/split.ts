/**
 * Bulk import, step 2: cut a source into songs. Office files and pasted collections mark
 * songs differently, so there are several rules; "auto" picks one per source and the user
 * can override it in the preview.
 */
import { parseLabel } from "@/lib/songs/paste-import";
import { searchKey } from "@/lib/search/ethiopic";

import type { Block, ImportSource } from "./extract";

export const SPLIT_MODES = ["auto", "headings", "numbered", "gaps", "one"] as const;
export type SplitMode = (typeof SPLIT_MODES)[number];
export type ResolvedMode = Exclude<SplitMode, "auto">;

export interface RawSong {
  source: string;
  title: string;
  /** Lyrics text for the paste parser (blank lines separate stanzas). */
  body: string;
}

/** A line of only "===" or "###" always separates songs (except in "one song per file"). */
const SEPARATOR = /^\s*(={3,}|#{3,})\s*$/u;
/** "12. Title", "፲፪. Title", "12) Title" — a numbered song title. */
const NUMBERED_TITLE = /^\s*(\d{1,4}|[፩-፼]{1,4})\s*[.)።፡]\s*(\S.*)$/u;
const NUMBER_PREFIX = /^\s*(\d{1,4}|[፩-፼]{1,4})\s*[.)።፡:-]\s+/u;

const ETHIOPIC_VALUES: Record<string, number> = {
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
  "፻": 100,
  "፼": 10000,
};

function numberValue(text: string): number {
  if (/^\d+$/.test(text)) return Number(text);
  let total = 0;
  let pending = 0;
  for (const ch of text) {
    const v = ETHIOPIC_VALUES[ch] ?? 0;
    if (v === 100 || v === 10000) {
      total += (pending || 1) * v;
      pending = 0;
    } else pending += v;
  }
  return total + pending;
}

/** Removes "12. " numbering and stray spaces from a title. */
export function cleanTitle(text: string): string {
  return text.replace(NUMBER_PREFIX, "").replace(/\s+/gu, " ").trim();
}

/** A heading that is really a section label ("Chorus", "ቁጥር 2") stays in the lyrics. */
const isSongHeading = (b: Block) =>
  b.type === "line" && b.heading === true && !parseLabel(b.text) && cleanTitle(b.text) !== "";

const isGap = (b: Block | undefined) =>
  !b || b.type === "blank" || b.type === "page" || b.type === "slide";

/** Lines that look like numbered song titles: after a gap, followed by more text. */
function numberedTitles(blocks: Block[]): number[] {
  const found: number[] = [];
  blocks.forEach((b, i) => {
    if (b.type !== "line" || !isGap(blocks[i - 1])) return;
    const m = NUMBERED_TITLE.exec(b.text);
    if (m && blocks[i + 1]?.type === "line") found.push(i);
  });
  return found;
}

/** The rule "auto" uses for a source. */
export function chooseMode(source: ImportSource): ResolvedMode {
  const headings = new Set(
    source.blocks
      .filter(isSongHeading)
      .map((b) => searchKey(cleanTitle((b as { text: string }).text))),
  );
  if (headings.size >= 2) return "headings";
  if (source.kind === "pptx") return "one";
  const numbered = numberedTitles(source.blocks).map((i) =>
    numberValue(NUMBERED_TITLE.exec((source.blocks[i] as { text: string }).text)![1]!),
  );
  if (numbered.length >= 5 && numbered.every((n, i) => i === 0 || n > numbered[i - 1]!))
    return "numbered";
  let blanks = 0;
  for (const b of source.blocks) {
    if (b.type === "page" || (b.type === "line" && SEPARATOR.test(b.text))) return "gaps";
    if (b.type === "blank") {
      blanks += 1;
      if (blanks === 2) return "gaps";
    } else blanks = 0;
  }
  return "one";
}

const baseName = (name: string) => name.replace(/\.[a-z0-9]+$/i, "").trim();

/** Joins blocks into lyrics text: one blank line between stanzas, none at the ends. */
function bodyText(blocks: Block[]): string {
  const lines: string[] = [];
  for (const b of blocks) {
    if (b.type === "line") lines.push(b.text);
    else if (lines.length && lines[lines.length - 1] !== "") lines.push("");
  }
  while (lines.length && lines[lines.length - 1] === "") lines.pop();
  return lines.join("\n");
}

/**
 * A song without a heading: its first line is the title when a blank line or a section
 * label follows it; otherwise songs are known by their first line, so it's the title and
 * stays in the lyrics.
 */
function titleFromFirstLine(blocks: Block[]): { title: string; rest: Block[] } {
  const i = blocks.findIndex((b) => b.type === "line");
  if (i < 0) return { title: "", rest: blocks };
  const first = blocks[i] as { text: string };
  if (parseLabel(first.text)) return { title: "", rest: blocks };
  const next = blocks[i + 1];
  const standalone = isGap(next) || (next?.type === "line" && parseLabel(next.text) !== null);
  return standalone
    ? { title: cleanTitle(first.text), rest: blocks.slice(i + 1) }
    : { title: cleanTitle(first.text), rest: blocks };
}

function song(source: string, title: string, blocks: Block[]): RawSong | null {
  const body = bodyText(blocks);
  if (!title && !body) return null;
  return { source, title, body };
}

function splitSegment(name: string, blocks: Block[], mode: ResolvedMode): RawSong[] {
  const songs: RawSong[] = [];
  const push = (s: RawSong | null) => s && songs.push(s);

  if (mode === "headings") {
    let title = "";
    let current: Block[] = [];
    const finish = () => {
      if (title) push(song(name, title, current));
      else if (current.some((b) => b.type === "line")) {
        const t = titleFromFirstLine(current);
        push(song(name, t.title, t.rest));
      }
    };
    for (const b of blocks) {
      if (isSongHeading(b)) {
        const text = cleanTitle((b as { text: string }).text);
        // Lyric decks often repeat the song title on every slide.
        if (title && searchKey(text) === searchKey(title)) continue;
        finish();
        title = text;
        current = [];
      } else current.push(b.type === "line" ? { type: "line", text: b.text } : b);
    }
    finish();
    return songs;
  }

  if (mode === "numbered") {
    const starts = new Set(numberedTitles(blocks));
    let current: Block[] = [];
    let title = "";
    const finish = () => {
      if (title) push(song(name, title, current));
      else if (current.some((b) => b.type === "line")) {
        const t = titleFromFirstLine(current);
        push(song(name, t.title, t.rest));
      }
    };
    blocks.forEach((b, i) => {
      if (starts.has(i)) {
        finish();
        title = cleanTitle((b as { text: string }).text);
        current = [];
      } else current.push(b);
    });
    finish();
    return songs;
  }

  if (mode === "gaps") {
    let current: Block[] = [];
    let blanks = 0;
    const finish = () => {
      if (!current.some((b) => b.type === "line")) return;
      const t = titleFromFirstLine(current);
      push(song(name, t.title, t.rest));
      current = [];
    };
    for (const b of blocks) {
      if (b.type === "page") {
        finish();
        blanks = 0;
      } else if (b.type === "blank") {
        blanks += 1;
        if (blanks === 2) finish();
        else current.push(b);
      } else {
        blanks = 0;
        current.push(b);
      }
    }
    finish();
    return songs;
  }

  // One song for the whole segment.
  const heading = blocks.find(isSongHeading) as { text: string } | undefined;
  if (heading) {
    const rest = blocks.filter(
      (b) =>
        !(
          isSongHeading(b) &&
          searchKey(cleanTitle((b as { text: string }).text)) ===
            searchKey(cleanTitle(heading.text))
        ),
    );
    push(
      song(
        name,
        cleanTitle(heading.text),
        rest.map((b) => (b.type === "line" ? { type: "line", text: b.text } : b)),
      ),
    );
  } else {
    const t = titleFromFirstLine(blocks);
    push(song(name, t.title, t.rest));
  }
  return songs;
}

/** Cuts a source into raw songs using `mode` ("auto" decides per source). */
export function splitSource(source: ImportSource, mode: SplitMode): RawSong[] {
  const resolved = mode === "auto" ? chooseMode(source) : mode;
  const segments: Block[][] = [[]];
  for (const b of source.blocks) {
    if (resolved !== "one" && b.type === "line" && SEPARATOR.test(b.text)) segments.push([]);
    else segments[segments.length - 1]!.push(b);
  }
  const songs = segments.flatMap((blocks) => splitSegment(source.name, blocks, resolved));
  // A whole file that is one song with no title: use the file name.
  if (songs.length === 1 && !songs[0]!.title && source.kind !== "paste")
    songs[0]!.title = baseName(source.name);
  return songs;
}
