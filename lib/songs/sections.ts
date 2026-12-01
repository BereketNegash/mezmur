/** Section vocabulary shared by the editor, the parser and (later) the slide engine. */

export const SECTION_TYPES = [
  "verse",
  "chorus",
  "pre_chorus",
  "bridge",
  "intro",
  "outro",
  "refrain",
  "tag",
  "custom",
] as const;

export type SectionType = (typeof SECTION_TYPES)[number];

export interface SectionLike {
  id: string;
  type: SectionType;
  number: number | null;
  label?: string | null;
}

const SHORT_CODES: Record<SectionType, string> = {
  verse: "V",
  chorus: "C",
  pre_chorus: "PC",
  bridge: "B",
  intro: "I",
  outro: "O",
  refrain: "R",
  tag: "T",
  custom: "X",
};

/** Compact code used in arrangement chips: V1, C, PC, B… */
export function sectionShortCode(section: Pick<SectionLike, "type" | "number">): string {
  return `${SHORT_CODES[section.type]}${section.number ?? ""}`;
}

/** Section types that are normally numbered (Verse 1, Verse 2…). */
export function isNumberedType(type: SectionType): boolean {
  return type === "verse";
}

/**
 * Re-numbers verses in order (1, 2, 3…) unless the user gave explicit numbers that are
 * already consistent. Other types keep their number (usually null).
 */
export function renumberVerses<T extends Pick<SectionLike, "type" | "number">>(sections: T[]): T[] {
  let next = 1;
  return sections.map((s) => {
    if (!isNumberedType(s.type)) return s;
    const number = next;
    next += 1;
    return s.number === number ? s : { ...s, number };
  });
}
