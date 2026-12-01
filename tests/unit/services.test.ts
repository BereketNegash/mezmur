import { describe, expect, it } from "vitest";

import { DEFAULT_THEME } from "@/lib/presentation/themes";
import {
  initialPresenterState,
  slideContent,
  type PresenterItem,
} from "@/lib/presentation/presenter";
import {
  duplicateItem,
  emptyItem,
  readCustomContent,
  serviceSchema,
  toSavePayload,
  type Service,
} from "@/lib/services/schema";
import { buildTextSlides } from "@/lib/slides/engine";
import { normalizeEntries } from "@/lib/studio/set-entries";

const ORG = "00000000-0000-4000-8000-000000000001";
const SONG = "00000000-0000-4000-8000-000000000301";

function service(items: Service["items"]): Service {
  return {
    id: crypto.randomUUID(),
    organizationId: ORG,
    title: "Sunday worship",
    date: "2026-12-06",
    notes: "",
    status: "draft",
    items,
  };
}

describe("service schema", () => {
  it("accepts every item kind", () => {
    const items = [
      emptyItem("song", SONG),
      emptyItem("custom"),
      emptyItem("scripture"),
      emptyItem("announcement"),
      emptyItem("blank"),
    ];
    expect(serviceSchema.safeParse(service(items)).success).toBe(true);
  });

  it("requires a title and a song for song items, and a real date", () => {
    expect(serviceSchema.safeParse({ ...service([]), title: "   " }).success).toBe(false);
    expect(serviceSchema.safeParse(service([emptyItem("song")])).success).toBe(false);
    expect(serviceSchema.safeParse({ ...service([]), date: "06/12/2026" }).success).toBe(false);
    expect(serviceSchema.safeParse({ ...service([]), date: "" }).success).toBe(true);
  });

  it("duplicates with a fresh id and the same content", () => {
    const original = { ...emptyItem("announcement"), title: "Welcome", text: "Tea after" };
    const copy = duplicateItem(original);
    expect(copy.id).not.toBe(original.id);
    expect({ ...copy, id: original.id }).toEqual(original);
  });

  it("maps to the save_service payload, keeping song fields only on songs", () => {
    const song = { ...emptyItem("song", SONG), notes: "key of G" };
    const verse = { ...emptyItem("scripture"), reference: " መዝሙር 23:1 ", text: "line" };
    const payload = toSavePayload(service([song, verse]));
    expect(payload.service_date).toBe("2026-12-06");
    expect(payload.items[0]).toMatchObject({
      kind: "song",
      song_id: SONG,
      custom_content: {},
      notes: "key of G",
    });
    expect(payload.items[1]).toMatchObject({
      kind: "scripture",
      song_id: null,
      custom_content: { title: "", text: "line", reference: "መዝሙር 23:1" },
    });
  });

  it("reads free-form custom_content defensively", () => {
    expect(readCustomContent(null)).toEqual({ title: "", text: "", reference: "" });
    expect(readCustomContent({ title: 3, text: "ok", extra: true })).toEqual({
      title: "",
      text: "ok",
      reference: "",
    });
  });
});

describe("text slides", () => {
  it("splits like lyrics and never changes the text", () => {
    const text = "one\ntwo\nthree\nfour\nfive";
    const slides = buildTextSlides("a", text);
    expect(slides.map((s) => s.lines)).toEqual([
      ["one", "two", "three"],
      ["four", "five"],
    ]);
    expect(buildTextSlides("b", "first\n---\nsecond").map((s) => s.lines)).toEqual([
      ["first"],
      ["second"],
    ]);
  });

  it("always gives at least one (empty) slide", () => {
    const slides = buildTextSlides("blank", "");
    expect(slides).toHaveLength(1);
    expect(slides[0]!.lines).toEqual([]);
  });

  it("shows a scripture reference as the secondary line", () => {
    const item: PresenterItem = {
      id: "s",
      songId: "",
      kind: "scripture",
      title: "",
      titleEn: null,
      secondary: "መዝሙር 23:1",
      lang: "am",
      slides: buildTextSlides("s", "text"),
    };
    const state = initialPresenterState(DEFAULT_THEME, "", [item]);
    expect(slideContent(state, { item: 0, slide: 0 })?.secondary).toBe("መዝሙር 23:1");
  });
});

describe("studio set entries", () => {
  it("upgrades quick sets saved before item kinds existed", () => {
    expect(normalizeEntries([{ id: "1", songId: SONG }])).toEqual([
      {
        id: "1",
        kind: "song",
        songId: SONG,
        sequence: null,
        sectionId: null,
        themeId: null,
        extra: false,
      },
    ]);
  });

  it("keeps text items and drops anything malformed", () => {
    const entries = normalizeEntries([
      { id: "2", kind: "announcement", title: "Welcome", text: 5, extra: true },
      { id: "3", kind: "video" },
      { kind: "song", songId: SONG },
      "nonsense",
    ]);
    expect(entries).toEqual([
      {
        id: "2",
        kind: "announcement",
        title: "Welcome",
        text: "",
        reference: "",
        themeId: null,
        extra: true,
      },
    ]);
    expect(normalizeEntries("not an array")).toEqual([]);
  });
});
