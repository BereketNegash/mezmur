/**
 * Sermon verses, step 3: verse slides on the shared stage — the protocol payload, the
 * converter, the text area (theme margins and footer) and the preview's look picker.
 * Placeholder text only (no Bible text).
 */
import { describe, expect, it } from "vitest";

import {
  initialLookId,
  lookOptions,
  previewAspects,
  previewTheme,
  studioThemeKey,
} from "@/lib/presentation/looks";
import { parseMessage, slideContentSchema, type DisplayState } from "@/lib/presentation/schema";
import { diffDisplayStates } from "@/lib/presentation/sync";
import { BUILT_IN_THEMES, DEFAULT_THEME, footerMetrics } from "@/lib/presentation/themes";
import { VERSE_LAYOUT, verseCapacity, verseFrame } from "@/lib/verses/layout";
import { verseSlideContent } from "@/lib/verses/present";
import type { VerseSlide } from "@/lib/verses/slides";

const slide = (over: Partial<VerseSlide> = {}): VerseSlide => ({
  id: "v1:0",
  reference: "ሮሜ 5፥1-2",
  pieces: [
    { verseId: "v1", number: 1, text: "የመጀመሪያው የማሳያ ጥቅስ።", part: 0, parts: 1 },
    { verseId: "v2", number: 2, text: "ሁለተኛው የማሳያ ጥቅስ።", part: 0, parts: 1 },
  ],
  lines: 2,
  overfull: false,
  ...over,
});

describe("verseSlideContent", () => {
  it("carries the reference and numbered verses, plus plain lines for older displays", () => {
    const content = verseSlideContent(slide(), "list:v1:0");
    expect(content.verses).toEqual({
      reference: "ሮሜ 5፥1-2",
      items: [
        { number: 1, text: "የመጀመሪያው የማሳያ ጥቅስ።" },
        { number: 2, text: "ሁለተኛው የማሳያ ጥቅስ።" },
      ],
    });
    expect(content.lines).toEqual(["ሮሜ 5፥1-2", "1 የመጀመሪያው የማሳያ ጥቅስ።", "2 ሁለተኛው የማሳያ ጥቅስ።"]);
    expect(content.lang).toBe("am");
    expect(content.secondary).toBeNull();
    expect(slideContentSchema.safeParse(content).success).toBe(true);
  });

  it("changes its key when the text changes, so the display shows the new text", () => {
    const a = verseSlideContent(slide(), "list:v1:0");
    const b = verseSlideContent(
      slide({
        pieces: [{ verseId: "v1", number: 1, text: "የተቀየረ ጽሑፍ።", part: 0, parts: 1 }],
      }),
      "list:v1:0",
    );
    expect(a.key).toMatch(/^list:v1:0:/);
    expect(b.key).not.toBe(a.key);
    expect(verseSlideContent(slide(), "list:v1:0").key).toBe(a.key);
  });

  it("marks English verses as English and leaves out a missing number", () => {
    const content = verseSlideContent(
      slide({
        reference: "Romans 5:1",
        pieces: [{ verseId: "v1", number: null, text: "A placeholder verse.", part: 1, parts: 2 }],
      }),
      "k",
    );
    expect(content.lang).toBe("en");
    expect(content.lines).toEqual(["Romans 5:1", "A placeholder verse."]);
    expect(content.verses?.items).toEqual([{ number: null, text: "A placeholder verse." }]);
  });

  it("stays inside the protocol limits for a slide crowded by hand", () => {
    const pieces = Array.from({ length: 60 }, (_, i) => ({
      verseId: `v${i}`,
      number: i + 1,
      text: "ጽሑፍ ".repeat(700),
      part: 0,
      parts: 1,
    }));
    const content = verseSlideContent(slide({ pieces }), "k".repeat(400));
    expect(slideContentSchema.safeParse(content).success).toBe(true);
    expect(content.verses?.items).toHaveLength(40);
  });
});

describe("the verse payload in the display protocol", () => {
  const base = { v: 1, session: "s", sender: "p", epoch: 1, seq: 1, type: "SLIDE_CHANGE" };
  const content = verseSlideContent(slide(), "list:v1:0");

  it("arrives intact", () => {
    expect(parseMessage({ ...base, slide: content })).toMatchObject({ slide: content });
  });

  it("rejects malformed verses", () => {
    const bad = (verses: unknown) => parseMessage({ ...base, slide: { ...content, verses } });
    expect(bad({ reference: "x", items: [] })).toBeNull();
    expect(bad({ reference: "x", items: [{ number: 0, text: "a" }] })).toBeNull();
    expect(bad({ reference: "x", items: [{ number: 1, text: "a".repeat(4001) }] })).toBeNull();
    expect(bad({ reference: "x".repeat(401), items: [{ number: 1, text: "a" }] })).toBeNull();
  });

  it("is sent again when only the verses change", () => {
    const state: DisplayState = {
      slide: content,
      black: false,
      clear: false,
      logo: false,
      logoText: "",
      logoUrl: null,
      theme: DEFAULT_THEME,
    };
    const changed = {
      ...content,
      verses: { ...content.verses!, items: [{ number: 3, text: "ሌላ ጥቅስ።" }] },
    };
    expect(diffDisplayStates(state, { ...state, slide: changed })).toEqual([
      { type: "SLIDE_CHANGE", slide: changed },
    ]);
    expect(diffDisplayStates(state, { ...state })).toEqual([]);
  });
});

describe("verse text area", () => {
  const wide = { w: 16, h: 9 };

  it("keeps the verse margins when the theme's safe area is smaller", () => {
    const f = verseFrame(wide, { safeArea: 6 });
    expect(f.padX).toBeCloseTo(1920 * VERSE_LAYOUT.marginX);
    expect(f.padTop).toBeCloseTo(1080 * VERSE_LAYOUT.marginY);
    expect(f.padBottom).toBeCloseTo(f.padTop);
    expect(f.font).toBeCloseTo(1080 * VERSE_LAYOUT.fontSize);
  });

  it("uses a larger safe area on every side, so left and right stay equal", () => {
    const f = verseFrame(wide, { safeArea: 15 });
    expect(f.padX).toBeCloseTo(162);
    expect(f.padTop).toBeCloseTo(162);
    expect(verseCapacity(wide, { safeArea: 15 }).widthEm).toBeLessThan(verseCapacity(wide).widthEm);
  });

  it("leaves room for the church-name footer", () => {
    const reserve = footerMetrics(DEFAULT_THEME).reserve;
    const f = verseFrame(wide, { safeArea: 6, footerReserve: reserve });
    expect(f.padBottom).toBeCloseTo((1080 * 6) / 100 + reserve);
    expect(verseCapacity(wide, { safeArea: 6, footerReserve: reserve }).lines).toBeLessThan(
      verseCapacity(wide, { safeArea: 6 }).lines,
    );
  });

  it("matches the step 2 capacity with the default theme", () => {
    expect(verseCapacity(wide, { safeArea: DEFAULT_THEME.safeArea })).toEqual(verseCapacity(wide));
  });
});

describe("preview looks", () => {
  const golden = BUILT_IN_THEMES.find((b) => b.id === "golden")!.theme;
  const churchTheme = { id: "t1", name: "የእሁድ ገጽታ", theme: golden };
  const studio = { ...DEFAULT_THEME, aspect: { w: 4, h: 3 }, safeArea: 10 };

  it("lists the studio's look, then the church themes, then the built-in ones", () => {
    const options = lookOptions({ studio, themes: [churchTheme], defaultThemeId: "t1" });
    expect(options.map((o) => o.id)).toEqual([
      "studio",
      "church:t1",
      ...BUILT_IN_THEMES.map((b) => `builtin:${b.id}`),
    ]);
    expect(options[1]).toMatchObject({ churchDefault: true, name: "የእሁድ ገጽታ" });
    expect(studioThemeKey("org")).toBe("mezmur.studio.theme.org");
  });

  it("ignores a stored studio look that no longer validates", () => {
    const options = lookOptions({ studio: { nonsense: true }, themes: [], defaultThemeId: null });
    expect(options.some((o) => o.kind === "studio")).toBe(false);
  });

  it("starts with the remembered look, else the studio's, else the church default", () => {
    const all = lookOptions({ studio, themes: [churchTheme], defaultThemeId: "t1" });
    expect(initialLookId(all, "builtin:daylight")).toBe("builtin:daylight");
    expect(initialLookId(all, "church:gone")).toBe("studio");
    const noStudio = lookOptions({ studio: null, themes: [churchTheme], defaultThemeId: "t1" });
    expect(initialLookId(noStudio, null)).toBe("church:t1");
    const nothing = lookOptions({ studio: null, themes: [], defaultThemeId: null });
    expect(initialLookId(nothing, null)).toBe("builtin:classic");
  });

  it("fits a look to the preview shape and the studio's margins", () => {
    const [, church] = lookOptions({ studio, themes: [churchTheme], defaultThemeId: null });
    const theme = previewTheme(church!, { w: 16, h: 10 }, studio);
    expect(theme.aspect).toEqual({ w: 16, h: 10 });
    expect(theme.safeArea).toBe(10);
    expect(theme.typography).toEqual(golden.typography);
    expect(previewTheme(church!, { w: 16, h: 9 }, null).safeArea).toBe(golden.safeArea);
  });

  it("offers the studio's screen shape when it is not a common one", () => {
    const common = [
      { w: 16, h: 9 },
      { w: 4, h: 3 },
    ];
    expect(previewAspects(common, null)).toEqual(common);
    expect(previewAspects(common, studio)).toEqual(common);
    expect(previewAspects(common, { ...studio, aspect: { w: 21, h: 9 } })).toEqual([
      ...common,
      { w: 21, h: 9 },
    ]);
  });
});
