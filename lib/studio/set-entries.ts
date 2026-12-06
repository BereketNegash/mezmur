import { presentationVerseListSchema, type PresentationVerseList } from "@/lib/verses/schema";

/**
 * What the studio's set list holds: songs, free-text items from a planned service, and
 * sermon verse lists (their verses are kept here, so a downloaded service has them offline).
 */
export type SetEntry =
  | {
      id: string;
      kind: "song";
      songId: string;
      /** Singing order chosen in the planner (section ids); null = the song's usual order. */
      sequence?: string[] | null;
      /** Only this section (e.g. just the chorus). */
      sectionId?: string | null;
      /** A church theme chosen in the planner for this item. */
      themeId?: string | null;
      extra?: boolean;
    }
  | {
      id: string;
      kind: "custom" | "scripture" | "announcement" | "blank";
      title: string;
      text: string;
      reference: string;
      themeId?: string | null;
      extra?: boolean;
    }
  | {
      id: string;
      kind: "verses";
      verseListId: string;
      list: PresentationVerseList;
      themeId?: string | null;
      extra?: boolean;
    };

export type VerseSetEntry = Extract<SetEntry, { kind: "verses" }>;

/** Quick sets saved before service items existed were `{ id, songId }`. */
export function normalizeEntries(value: unknown): SetEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw): SetEntry[] => {
    if (!raw || typeof raw !== "object") return [];
    const e = raw as Record<string, unknown>;
    if (typeof e.id !== "string") return [];
    const extra = e.extra === true;
    const themeId = typeof e.themeId === "string" ? e.themeId : null;
    if ((e.kind === undefined || e.kind === "song") && typeof e.songId === "string") {
      return [
        {
          id: e.id,
          kind: "song",
          songId: e.songId,
          sequence: Array.isArray(e.sequence)
            ? e.sequence.filter((s): s is string => typeof s === "string")
            : null,
          sectionId: typeof e.sectionId === "string" ? e.sectionId : null,
          themeId,
          extra,
        },
      ];
    }
    if (
      e.kind === "custom" ||
      e.kind === "scripture" ||
      e.kind === "announcement" ||
      e.kind === "blank"
    ) {
      const str = (x: unknown) => (typeof x === "string" ? x : "");
      return [
        {
          id: e.id,
          kind: e.kind,
          title: str(e.title),
          text: str(e.text),
          reference: str(e.reference),
          themeId,
          extra,
        },
      ];
    }
    if (e.kind === "verses" && typeof e.verseListId === "string") {
      const list = presentationVerseListSchema.safeParse(e.list);
      if (!list.success || list.data.id !== e.verseListId) return [];
      return [
        { id: e.id, kind: "verses", verseListId: e.verseListId, list: list.data, themeId, extra },
      ];
    }
    return [];
  });
}

/** Puts the latest saved verses into the set's verse list entries (same entries if unchanged). */
export function withFreshVerses(
  entries: SetEntry[],
  lists: Record<string, PresentationVerseList>,
): SetEntry[] {
  let changed = false;
  const next = entries.map((e) => {
    if (e.kind !== "verses") return e;
    const fresh = lists[e.verseListId];
    if (!fresh || JSON.stringify(fresh) === JSON.stringify(e.list)) return e;
    changed = true;
    return { ...e, list: fresh };
  });
  return changed ? next : entries;
}
