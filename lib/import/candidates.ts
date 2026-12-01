/**
 * Bulk import, step 3: raw songs → reviewed candidates → songs ready for `save_song`.
 */
import { isPlainOrder, parsePastedLyrics, type ParsedSection } from "@/lib/songs/paste-import";
import { searchKey } from "@/lib/search/ethiopic";
import type { RightsStatus, SongInput } from "@/lib/validation/song";

import type { RawSong } from "./split";

export const MAX_IMPORT_SONGS = 500;

export type CandidateIssue = "noLyrics" | "tooLong" | "repeated";

export interface ImportCandidate {
  key: string;
  source: string;
  title: string;
  language: "am" | "en";
  sections: ParsedSection[];
  order: number[];
  firstLine: string;
  issues: CandidateIssue[];
}

const ETHIOPIC = /[ሀ-፿ⶀ-⷟꬀-꬯]/gu;
const LATIN = /[a-z]/gi;

export function detectLanguage(text: string): "am" | "en" {
  const ethiopic = text.match(ETHIOPIC)?.length ?? 0;
  const latin = text.match(LATIN)?.length ?? 0;
  return latin > ethiopic * 2 ? "en" : "am";
}

export function toCandidates(raw: RawSong[]): ImportCandidate[] {
  const seen = new Set<string>();
  return raw.slice(0, MAX_IMPORT_SONGS).map((song, index) => {
    const parsed = parsePastedLyrics(song.body);
    const firstLine =
      parsed.sections[0]?.lyrics.split("\n").find((l) => l.trim() && l.trim() !== "---") ?? "";
    const title = (song.title || firstLine).trim();
    const issues: CandidateIssue[] = [];
    if (parsed.sections.length === 0) issues.push("noLyrics");
    if (
      title.length > 200 ||
      parsed.sections.length > 100 ||
      parsed.sections.some((s) => s.lyrics.length > 5000)
    )
      issues.push("tooLong");
    const identity = `${searchKey(title)}|${searchKey(firstLine)}`;
    if (seen.has(identity)) issues.push("repeated");
    seen.add(identity);
    return {
      key: `${index}`,
      source: song.source,
      title,
      language: detectLanguage(`${title} ${song.body}`),
      sections: parsed.sections,
      order: parsed.order,
      firstLine,
      issues,
    };
  });
}

/** Problems that stop a song from being imported at all. */
export const blocking = (c: Pick<ImportCandidate, "issues" | "title">) =>
  !c.title.trim() || c.issues.includes("noLyrics") || c.issues.includes("tooLong");

export interface ImportDefaults {
  organizationId: string;
  artistIds: string[];
  albumId: string | null;
  rightsStatus: RightsStatus;
  sourceNote: string;
}

/** The song the editor would have produced from the same pasted lyrics. */
export function toSongInput(candidate: ImportCandidate, defaults: ImportDefaults): SongInput {
  const sections = candidate.sections.map((s) => ({ ...s, id: crypto.randomUUID() }));
  const plain = isPlainOrder({ sections: candidate.sections, order: candidate.order });
  return {
    id: crypto.randomUUID(),
    organizationId: defaults.organizationId,
    titleAm: candidate.title.trim(),
    titleEn: "",
    transliteration: "",
    language: candidate.language,
    key: "",
    tempo: null,
    categoryId: null,
    albumId: defaults.albumId,
    artistIds: defaults.artistIds,
    rightsStatus: defaults.rightsStatus,
    copyrightOwner: "",
    licenseReference: "",
    sourceNote: defaults.sourceNote,
    sections,
    arrangement: plain ? [] : candidate.order.map((i) => sections[i]!.id),
  };
}
