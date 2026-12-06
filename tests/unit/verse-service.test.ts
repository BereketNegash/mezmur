/**
 * Sermon verses, step 4: verse lists in the order of service and in the studio — the service
 * item, the studio's set entries, and verse slides in the presenter.
 * Placeholder text only (no Bible text).
 */
import { describe, expect, it } from "vitest";

import {
  initialPresenterState,
  presenterReducer,
  slideContent,
  toDisplayState,
  type PresenterItem,
} from "@/lib/presentation/presenter";
import { slideContentSchema } from "@/lib/presentation/schema";
import { DEFAULT_THEME } from "@/lib/presentation/themes";
import { emptyItem, serviceSchema, toSavePayload, type Service } from "@/lib/services/schema";
import { buildTextSlides, DEFAULT_SLIDE_SETTINGS } from "@/lib/slides/engine";
import { normalizeEntries, withFreshVerses } from "@/lib/studio/set-entries";
import { verseCapacity } from "@/lib/verses/layout";
import { versePresenterSlides } from "@/lib/verses/present";
import type { PresentationVerseList } from "@/lib/verses/schema";
import { buildVerseSlides } from "@/lib/verses/slides";

const ORG = "00000000-0000-4000-8000-000000000001";
const LIST = "00000000-0000-4000-8000-000000000501";
const verseId = (n: number) => `00000000-0000-4000-8000-0000000006${String(n).padStart(2, "0")}`;

const list = (over: Partial<PresentationVerseList> = {}): PresentationVerseList => ({
  id: LIST,
  title: "የእሁድ ስብከት – ተስፋ",
  slideMode: "auto",
  versesPerSlide: 2,
  items: [1, 2, 3].map((n) => ({
    id: verseId(n),
    reference: "ሮሜ 5፥1-3",
    verseNumber: n,
    text: `የማሳያ ጥቅስ ቁጥር ${n}።`,
    breakBefore: "auto" as const,
  })),
  ...over,
});

const service = (items: Service["items"]): Service => ({
  id: crypto.randomUUID(),
  organizationId: ORG,
  title: "የእሁድ አገልግሎት",
  date: "2026-12-07",
  notes: "",
  status: "draft",
  items,
});

describe("a verse list in the order of service", () => {
  it("is an item that needs a list", () => {
    const item = emptyItem("verses", null, LIST);
    expect(item).toMatchObject({ kind: "verses", verseListId: LIST, songId: null });
    expect(serviceSchema.safeParse(service([item])).success).toBe(true);
    expect(serviceSchema.safeParse(service([emptyItem("verses")])).success).toBe(false);
  });

  it("saves the list only on verse items, with no text of its own", () => {
    const song = { ...emptyItem("song", verseId(9)), verseListId: LIST };
    const payload = toSavePayload(service([emptyItem("verses", null, LIST), song]));
    expect(payload.items[0]).toMatchObject({
      kind: "verses",
      verse_list_id: LIST,
      song_id: null,
      custom_content: {},
    });
    expect(payload.items[1]).toMatchObject({ kind: "song", verse_list_id: null });
  });

  it("older saved items without a list field still parse", () => {
    const { verseListId: _gone, ...old } = emptyItem("blank");
    const parsed = serviceSchema.parse(service([old as Service["items"][number]]));
    expect(parsed.items[0]!.verseListId).toBeNull();
  });
});

describe("studio set entries for verse lists", () => {
  const entry = { id: "e1", kind: "verses", verseListId: LIST, list: list(), themeId: "t1" };

  it("keep the list's verses, so a downloaded service has them offline", () => {
    expect(normalizeEntries([entry])).toEqual([{ ...entry, extra: false }]);
  });

  it("drop entries whose verses are missing, malformed or belong to another list", () => {
    expect(
      normalizeEntries([
        { id: "a", kind: "verses", verseListId: LIST },
        { id: "b", kind: "verses", verseListId: LIST, list: { ...list(), items: "x" } },
        { id: "c", kind: "verses", verseListId: verseId(1), list: list() },
        { id: "d", kind: "verses", list: list() },
      ]),
    ).toEqual([]);
  });

  it("fall back to sensible slide settings when stored ones are out of range", () => {
    const [e] = normalizeEntries([
      { ...entry, list: { ...list(), slideMode: "sideways", versesPerSlide: 9 } },
    ]);
    expect(e).toMatchObject({ list: { slideMode: "auto", versesPerSlide: 2 } });
  });

  it("take the latest saved verses, and change nothing when nothing changed", () => {
    const entries = normalizeEntries([entry, { id: "s", kind: "song", songId: verseId(9) }]);
    expect(withFreshVerses(entries, { [LIST]: list() })).toBe(entries);
    expect(withFreshVerses(entries, {})).toBe(entries);
    const edited = list({ title: "ሌላ ርዕስ", slideMode: "fixed", versesPerSlide: 1 });
    const fresh = withFreshVerses(entries, { [LIST]: edited });
    expect(fresh).not.toBe(entries);
    expect(fresh[0]).toMatchObject({ id: "e1", themeId: "t1", list: edited });
    expect(fresh[1]).toBe(entries[1]);
  });
});

describe("verse slides in the presenter", () => {
  const capacity = verseCapacity({ w: 16, h: 9 });
  const verseItem = (l = list()): PresenterItem => ({
    id: "e1",
    songId: "",
    kind: "verses",
    verseListId: l.id,
    title: l.title,
    titleEn: null,
    lang: "am",
    slides: versePresenterSlides(
      buildVerseSlides(l.items, { mode: l.slideMode, versesPerSlide: l.versesPerSlide, capacity }),
    ),
  });
  const textItem = (id: string): PresenterItem => ({
    id,
    songId: "",
    kind: "custom",
    title: "ማስታወቂያ",
    titleEn: "Announcement",
    lang: "am",
    slides: buildTextSlides(id, "የማሳያ ማስታወቂያ", DEFAULT_SLIDE_SETTINGS),
  });

  it("carry the reference and numbered verses to the projector", () => {
    const fixed = verseItem(list({ slideMode: "fixed", versesPerSlide: 2 }));
    expect(fixed.slides.map((s) => s.verses?.reference)).toEqual(["ሮሜ 5፥1-2", "ሮሜ 5፥3"]);
    const state = initialPresenterState(DEFAULT_THEME, "", [fixed]);
    const content = slideContent(state, { item: 0, slide: 0 })!;
    expect(content).toMatchObject({
      key: `e1/${fixed.slides[0]!.id}`,
      secondary: null,
      lang: "am",
      verses: {
        reference: "ሮሜ 5፥1-2",
        items: [
          { number: 1, text: "የማሳያ ጥቅስ ቁጥር 1።" },
          { number: 2, text: "የማሳያ ጥቅስ ቁጥር 2።" },
        ],
      },
    });
    expect(slideContentSchema.safeParse(content).success).toBe(true);
  });

  it("send an edited verse as a new slide", () => {
    const before = verseItem().slides[0]!.id;
    const edited = list();
    edited.items[0] = { ...edited.items[0]!, text: "የተስተካከለ የማሳያ ጥቅስ።" };
    expect(verseItem(edited).slides[0]!.id).not.toBe(before);
    expect(verseItem().slides[0]!.id).toBe(before);
  });

  it("use the slide's own language", () => {
    const english = verseItem(
      list({
        items: [
          {
            id: verseId(1),
            reference: "Romans 5:1",
            verseNumber: 1,
            text: "A placeholder verse.",
            breakBefore: "auto",
          },
        ],
      }),
    );
    const state = initialPresenterState(DEFAULT_THEME, "", [english]);
    expect(slideContent(state, { item: 0, slide: 0 })?.lang).toBe("en");
  });

  it("are stepped through between other items with next and previous", () => {
    const fixed = verseItem(list({ slideMode: "fixed", versesPerSlide: 1 }));
    let state = initialPresenterState(DEFAULT_THEME, "", [textItem("a"), fixed, textItem("b")]);
    const shown: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      state = presenterReducer(state, { type: "next" });
      const slide = toDisplayState(state).slide!;
      shown.push(slide.verses?.reference ?? slide.lines.join(" "));
    }
    expect(shown).toEqual(["የማሳያ ማስታወቂያ", "ሮሜ 5፥1", "ሮሜ 5፥2", "ሮሜ 5፥3", "የማሳያ ማስታወቂያ"]);
    state = presenterReducer(state, { type: "prev" });
    expect(toDisplayState(state).slide?.verses?.reference).toBe("ሮሜ 5፥3");
  });

  it("go black and clear like every other slide, keeping the verse ready", () => {
    let state = initialPresenterState(DEFAULT_THEME, "", [verseItem()]);
    state = presenterReducer(state, { type: "next" });
    state = presenterReducer(state, { type: "toggleBlack" });
    expect(toDisplayState(state)).toMatchObject({ black: true });
    state = presenterReducer(presenterReducer(state, { type: "toggleBlack" }), {
      type: "toggleClear",
    });
    const shown = toDisplayState(state);
    expect(shown).toMatchObject({ black: false, clear: true });
    expect(shown.slide?.verses?.reference).toBe("ሮሜ 5፥1-3");
  });
});
