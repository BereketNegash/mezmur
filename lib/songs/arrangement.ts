/**
 * Arrangements: the singing order of a song as a list of section ids, repeats allowed
 * (V1, C, V2, C, B, C, C) — no lyrics are copied. Pure functions; used by the editor,
 * the reading view and the slide engine (M2).
 */
import { sectionShortCode, type SectionLike } from "./sections";

/** Plain section order. */
export function defaultSequence(sections: Pick<SectionLike, "id">[]): string[] {
  return sections.map((s) => s.id);
}

/** Drops ids that no longer exist (e.g. after a section was deleted). */
export function cleanSequence(
  sequence: readonly string[] | null | undefined,
  sections: Pick<SectionLike, "id">[],
): string[] {
  if (!sequence) return [];
  const ids = new Set(sections.map((s) => s.id));
  return sequence.filter((id) => ids.has(id));
}

/** True when the sequence is empty or identical to the plain section order. */
export function isDefaultOrder(
  sequence: readonly string[] | null | undefined,
  sections: Pick<SectionLike, "id">[],
): boolean {
  const cleaned = cleanSequence(sequence, sections);
  if (cleaned.length === 0) return true;
  const plain = defaultSequence(sections);
  return cleaned.length === plain.length && cleaned.every((id, i) => id === plain[i]);
}

/**
 * Sections in singing order. Falls back to the plain order when there is no (valid)
 * arrangement. Repeated entries return the same section object again.
 */
export function expandArrangement<T extends Pick<SectionLike, "id">>(
  sections: T[],
  sequence?: readonly string[] | null,
): T[] {
  const byId = new Map(sections.map((s) => [s.id, s]));
  const cleaned = cleanSequence(sequence, sections);
  if (cleaned.length === 0) return [...sections];
  return cleaned.map((id) => byId.get(id)!);
}

/** "V1 C V2 C B C C" — a readable summary of the order. */
export function describeSequence(
  sections: SectionLike[],
  sequence?: readonly string[] | null,
): string {
  return expandArrangement(sections, sequence).map(sectionShortCode).join(" ");
}

/** Moves an item within the sequence (drag-and-drop). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length)
    return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}
