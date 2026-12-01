import { describe, expect, it, vi } from "vitest";

import {
  ASPECT_PRESETS,
  letterbox,
  parseAspect,
  presetFor,
  stageSize,
} from "@/lib/presentation/aspect";
import { largestFittingSize } from "@/lib/presentation/autofit";
import { BACKGROUND_CATEGORIES, BACKGROUNDS, backgroundById } from "@/lib/presentation/backgrounds";
import { StoragePresentationChannel } from "@/lib/presentation/channel";
import {
  applyMessage,
  connectionStatus,
  emptyDisplayModel,
} from "@/lib/presentation/display-model";
import { commandForKey, isTypingTarget } from "@/lib/presentation/keyboard";
import {
  initialPresenterState,
  nextCursor,
  presenterReducer,
  previewCursor,
  toDisplayState,
  type PresenterItem,
  type PresenterState,
} from "@/lib/presentation/presenter";
import {
  parseMessage,
  PROTOCOL_VERSION,
  themeSchema,
  type PresentationMessage,
} from "@/lib/presentation/schema";
import { BUILT_IN_THEMES, DEFAULT_THEME, fontSizeRange } from "@/lib/presentation/themes";
import { buildSlides } from "@/lib/slides/engine";

const meta = (seq: number, epoch = 1) => ({
  v: PROTOCOL_VERSION,
  session: "s1",
  sender: "p",
  epoch,
  seq,
});

function item(id: string, slideCount: number, lang: "am" | "en" = "am"): PresenterItem {
  const lyrics = Array.from({ length: slideCount }, (_, i) => `line ${id}${i + 1}`).join("\n---\n");
  return {
    id,
    songId: `song-${id}`,
    title: `Title ${id}`,
    titleEn: `English ${id}`,
    lang,
    slides: buildSlides([{ id: `${id}-s`, type: "verse", number: 1, lyrics }], null),
  };
}

const withItems = (...items: PresenterItem[]): PresenterState =>
  initialPresenterState(DEFAULT_THEME, "Church", items);
const run = (state: PresenterState, ...actions: Parameters<typeof presenterReducer>[1][]) =>
  actions.reduce(presenterReducer, state);

describe("protocol", () => {
  it("accepts valid messages, as objects or JSON", () => {
    const msg = { ...meta(1), type: "BLACK", on: true };
    expect(parseMessage(msg)).toEqual(msg);
    expect(parseMessage(JSON.stringify(msg))).toEqual(msg);
  });

  it("rejects wrong versions, unknown types and malformed payloads", () => {
    expect(parseMessage({ ...meta(1), v: 2, type: "BLACK", on: true })).toBeNull();
    expect(parseMessage({ ...meta(1), type: "SELF_DESTRUCT" })).toBeNull();
    expect(parseMessage({ ...meta(1), type: "BLACK", on: "yes" })).toBeNull();
    expect(
      parseMessage({
        ...meta(1),
        type: "SLIDE_CHANGE",
        slide: { key: "k", lines: [1], secondary: null, lang: "am" },
      }),
    ).toBeNull();
    expect(parseMessage("{not json")).toBeNull();
    expect(parseMessage(null)).toBeNull();
  });

  it("every built-in theme is valid", () => {
    for (const t of BUILT_IN_THEMES)
      expect(themeSchema.safeParse(t.theme).success, t.id).toBe(true);
  });
});

describe("aspect ratios", () => {
  it("sizes stages with the long side at 1920", () => {
    expect(stageSize({ w: 16, h: 9 })).toEqual({ width: 1920, height: 1080 });
    expect(stageSize({ w: 4, h: 3 })).toEqual({ width: 1920, height: 1440 });
    expect(stageSize({ w: 9, h: 16 })).toEqual({ width: 1080, height: 1920 });
    expect(stageSize({ w: 4, h: 1 })).toEqual({ width: 1920, height: 480 });
  });

  it("letterboxes into any viewport", () => {
    expect(letterbox({ width: 1920, height: 1080 }, { width: 1024, height: 768 })).toEqual({
      scale: 1024 / 1920,
      offsetX: 0,
      offsetY: (768 - 1080 * (1024 / 1920)) / 2,
    });
    const tall = letterbox({ width: 1080, height: 1920 }, { width: 1920, height: 1080 });
    expect(tall.offsetY).toBe(0);
    expect(tall.offsetX).toBeGreaterThan(0);
  });

  it("parses custom ratios and recognises presets", () => {
    expect(parseAspect("5:2")).toEqual({ w: 5, h: 2 });
    expect(parseAspect("1920x1080")).toBeNull();
    expect(parseAspect("10:1")).toBeNull();
    expect(presetFor({ w: 32, h: 18 })?.id).toBe("16:9");
    expect(ASPECT_PRESETS.some((p) => p.led)).toBe(true);
  });
});

describe("auto-fit", () => {
  it("finds the largest size that fits", () => {
    expect(largestFittingSize(10, 200, (s) => s <= 87)).toBe(87);
    expect(largestFittingSize(10, 200, () => true)).toBe(200);
    expect(largestFittingSize(10, 200, () => false)).toBe(10);
  });

  it("keeps sizes within a sensible range for every aspect", () => {
    for (const preset of ASPECT_PRESETS) {
      const { min, max } = fontSizeRange({ ...DEFAULT_THEME, aspect: preset.aspect });
      expect(min).toBeGreaterThanOrEqual(16);
      expect(max).toBeGreaterThan(min);
    }
  });
});

describe("keyboard", () => {
  const key = (k: string, extra = {}) => commandForKey({ key: k, ...extra }, { tagName: "BODY" });
  it.each([
    ["ArrowRight", "next"],
    [" ", "next"],
    ["PageDown", "next"],
    ["ArrowLeft", "prev"],
    ["PageUp", "prev"],
    ["Home", "first"],
    ["End", "last"],
    ["Enter", "enter"],
    ["b", "black"],
    ["B", "black"],
    [".", "black"],
    ["c", "clear"],
    ["l", "logo"],
    ["Escape", "escape"],
  ])("%j → %s", (k, type) => {
    expect(key(k)?.type).toBe(type);
  });

  it("maps digits", () => {
    expect(key("7")).toEqual({ type: "digit", digit: 7 });
  });

  it("ignores keys while typing and with modifiers", () => {
    expect(commandForKey({ key: "b" }, { tagName: "INPUT" })).toBeNull();
    expect(commandForKey({ key: "ArrowRight" }, { tagName: "TEXTAREA" })).toBeNull();
    expect(commandForKey({ key: " " }, { tagName: "DIV", isContentEditable: true })).toBeNull();
    expect(commandForKey({ key: "c", ctrlKey: true }, null)).toBeNull();
    expect(isTypingTarget({ tagName: "BUTTON", getAttribute: () => "combobox" })).toBe(true);
    expect(isTypingTarget({ tagName: "BUTTON", getAttribute: () => null })).toBe(false);
  });
});

describe("backgrounds", () => {
  it("ships 15–20 original still backgrounds plus moving loops, covering every category", () => {
    const still = BACKGROUNDS.filter((b) => !b.motion);
    expect(still.length).toBeGreaterThanOrEqual(15);
    expect(still.length).toBeLessThanOrEqual(20);
    expect(BACKGROUNDS.filter((b) => b.motion).length).toBeGreaterThanOrEqual(5);
    expect(new Set(BACKGROUNDS.map((b) => b.id)).size).toBe(BACKGROUNDS.length);
    for (const category of BACKGROUND_CATEGORIES) {
      expect(
        BACKGROUNDS.some((b) => b.category === category),
        category,
      ).toBe(true);
    }
  });

  it("falls back to black for unknown ids", () => {
    expect(backgroundById("does-not-exist").id).toBe("black");
  });

  it("every theme points at an existing background", () => {
    for (const t of BUILT_IN_THEMES)
      expect(backgroundById(t.theme.background.id).id).toBe(t.theme.background.id);
  });
});

describe("presenter", () => {
  const a = item("a", 2);
  const empty = item("e", 0);
  const b = item("b", 3);

  it("starts on the selected item and moves across items, skipping empty ones", () => {
    let s = withItems(a, empty, b);
    s = run(s, { type: "next" });
    expect(s.live).toEqual({ item: 0, slide: 0 });
    s = run(s, { type: "next" }, { type: "next" });
    expect(s.live).toEqual({ item: 2, slide: 0 });
    s = run(s, { type: "prev" });
    expect(s.live).toEqual({ item: 0, slide: 1 });
  });

  it("stays on the last slide at the end and the first at the start", () => {
    let s = run(
      withItems(a),
      { type: "next" },
      { type: "next" },
      { type: "next" },
      { type: "next" },
    );
    expect(s.live).toEqual({ item: 0, slide: 1 });
    s = run(s, { type: "prev" }, { type: "prev" }, { type: "prev" });
    expect(s.live).toEqual({ item: 0, slide: 0 });
  });

  it("jumps by number and to first/last within the live item", () => {
    let s = run(
      withItems(a, b),
      { type: "goLive", cursor: { item: 1, slide: 0 } },
      { type: "jump", number: 3 },
    );
    expect(s.live).toEqual({ item: 1, slide: 2 });
    s = run(s, { type: "first" });
    expect(s.live).toEqual({ item: 1, slide: 0 });
    s = run(s, { type: "last" });
    expect(s.live).toEqual({ item: 1, slide: 2 });
    expect(run(s, { type: "jump", number: 9 }).live).toEqual({ item: 1, slide: 2 });
  });

  it("previews the next slide, or the start of a newly selected item", () => {
    let s = run(withItems(a, b), { type: "next" });
    expect(previewCursor(s)).toEqual({ item: 0, slide: 1 });
    s = run(s, { type: "selectItem", item: 1 });
    expect(previewCursor(s)).toEqual({ item: 1, slide: 0 });
    expect(s.live).toEqual({ item: 0, slide: 0 });
    expect(nextCursor(s, { item: 1, slide: 2 })).toBeNull();
  });

  it("black stays on while navigating; clear and logo are lifted by showing a slide", () => {
    let s = run(withItems(a), { type: "next" }, { type: "toggleBlack" }, { type: "toggleClear" });
    expect([s.black, s.clear]).toEqual([true, true]);
    s = run(s, { type: "next" });
    expect([s.black, s.clear]).toEqual([true, false]);
    s = run(s, { type: "toggleLogo" });
    expect(s.logo).toBe(true);
    s = run(s, { type: "toggleClear" });
    expect([s.logo, s.clear]).toEqual([false, true]);
  });

  it("derives the audience state, with the optional English title line", () => {
    let s = run(withItems(a), { type: "next" });
    expect(toDisplayState(s).slide).toEqual({
      key: "a/0:a-s:0",
      lines: ["line a1"],
      secondary: null,
      lang: "am",
    });
    s = run(s, {
      type: "setTheme",
      theme: { ...DEFAULT_THEME, typography: { ...DEFAULT_THEME.typography, secondary: "title" } },
    });
    expect(toDisplayState(s).slide?.secondary).toBe("English a");
  });

  it("keeps the live slide when the set changes around it", () => {
    let s = run(withItems(a, b), { type: "goLive", cursor: { item: 1, slide: 1 } });
    s = run(s, { type: "setItems", items: [b, a] });
    expect(s.live).toEqual({ item: 0, slide: 1 });
    s = run(s, { type: "setItems", items: [a] });
    expect(s.live).toBeNull();
  });
});

describe("display model", () => {
  const state = toDisplayState(run(withItems(item("a", 2)), { type: "next" }));
  const snapshot = (seq: number, epoch = 1): PresentationMessage => ({
    ...meta(seq, epoch),
    type: "STATE_SNAPSHOT",
    state,
  });

  it("ignores updates until the first snapshot", () => {
    expect(applyMessage(emptyDisplayModel, { ...meta(1), type: "BLACK", on: true })).toBe(
      emptyDisplayModel,
    );
  });

  it("applies updates in order and ignores stale ones", () => {
    let m = applyMessage(emptyDisplayModel, snapshot(5));
    m = applyMessage(m, { ...meta(6), type: "BLACK", on: true });
    expect(m.state?.black).toBe(true);
    m = applyMessage(m, { ...meta(4), type: "BLACK", on: false });
    expect(m.state?.black).toBe(true);
    m = applyMessage(m, { ...meta(7), type: "SLIDE_CHANGE", slide: null });
    expect(m.state?.slide).toBeNull();
  });

  it("a newer presenter instance (epoch) always wins", () => {
    let m = applyMessage(emptyDisplayModel, snapshot(50, 1));
    m = applyMessage(m, snapshot(1, 2));
    expect([m.epoch, m.seq]).toEqual([2, 1]);
    m = applyMessage(m, snapshot(99, 1));
    expect(m.epoch).toBe(2);
  });

  it("showing a slide lifts clear and logo on the display too", () => {
    let m = applyMessage(emptyDisplayModel, snapshot(1));
    m = applyMessage(m, { ...meta(2), type: "CLEAR", on: true });
    m = applyMessage(m, { ...meta(3), type: "SLIDE_CHANGE", slide: state.slide });
    expect(m.state?.clear).toBe(false);
  });

  it("reports connection status from heartbeat replies", () => {
    expect(connectionStatus(null, 10_000)).toBe("none");
    expect(connectionStatus(9_000, 10_000)).toBe("connected");
    expect(connectionStatus(0, 10_000)).toBe("reconnecting");
    expect(connectionStatus(0, 20_000)).toBe("disconnected");
  });
});

describe("storage channel (fallback transport)", () => {
  it("delivers valid messages for its session and drops everything else", () => {
    const target = new EventTarget();
    const written: string[] = [];
    const storage = { setItem: (_k: string, v: string) => written.push(v) };
    const channel = new StoragePresentationChannel("s1", target as unknown as Window, storage);
    const received = vi.fn();
    const unsubscribe = channel.subscribe(received);

    const msg: PresentationMessage = { ...meta(1), type: "PING" };
    channel.post(msg);
    channel.post(msg);
    expect(written).toHaveLength(2);
    expect(written[0]).not.toBe(written[1]); // nonce forces a change event

    const fire = (key: string, newValue: string | null) =>
      target.dispatchEvent(Object.assign(new Event("storage"), { key, newValue }));
    fire("mezmur-presentation-s1:message", written[0]!);
    fire(
      "mezmur-presentation-s1:message",
      JSON.stringify({ message: { ...msg, session: "other" } }),
    );
    fire("mezmur-presentation-s1:message", "garbage");
    fire("unrelated", written[0]!);
    expect(received).toHaveBeenCalledTimes(1);
    expect(received).toHaveBeenCalledWith(msg);

    unsubscribe();
    fire("mezmur-presentation-s1:message", written[1]!);
    expect(received).toHaveBeenCalledTimes(1);
  });
});

describe("presenter restore and message planning", () => {
  it("restores the live slide after a presenter refresh, dropping invalid cursors", async () => {
    const { diffDisplayStates } = await import("@/lib/presentation/sync");
    const base = withItems(item("a", 2), item("b", 2));
    const restored = presenterReducer(base, {
      type: "restore",
      live: { item: 1, slide: 1 },
      selectedItem: 1,
      black: true,
      clear: false,
      logo: false,
    });
    expect([restored.live, restored.black]).toEqual([{ item: 1, slide: 1 }, true]);
    expect(
      presenterReducer(base, {
        type: "restore",
        live: { item: 5, slide: 0 },
        selectedItem: 9,
        black: false,
        clear: false,
        logo: false,
      }).live,
    ).toBeNull();
    expect(diffDisplayStates(null, toDisplayState(restored))[0]?.type).toBe("STATE_SNAPSHOT");
  });

  it("sends the smallest set of messages", async () => {
    const { diffDisplayStates } = await import("@/lib/presentation/sync");
    const s0 = run(withItems(item("a", 3)), { type: "next" });
    const d0 = toDisplayState(s0);
    const types = (next: PresenterState) =>
      diffDisplayStates(d0, toDisplayState(next)).map((m) => m.type);

    expect(types(run(s0, { type: "next" }))).toEqual(["SLIDE_CHANGE"]);
    expect(types(run(s0, { type: "toggleBlack" }))).toEqual(["BLACK"]);
    expect(types(run(s0, { type: "toggleClear" }))).toEqual(["CLEAR"]);
    const bg = { ...DEFAULT_THEME, background: { ...DEFAULT_THEME.background, overlay: 0.5 } };
    expect(types(run(s0, { type: "setTheme", theme: bg }))).toEqual(["BACKGROUND_CHANGE"]);
    const font = {
      ...DEFAULT_THEME,
      typography: { ...DEFAULT_THEME.typography, fontFamily: "serif" as const },
    };
    expect(types(run(s0, { type: "setTheme", theme: font }))).toEqual(["THEME_CHANGE"]);
    expect(diffDisplayStates(d0, d0)).toEqual([]);

    // Going to the next slide while "clear" is on: one SLIDE_CHANGE lifts it on the display.
    const cleared = run(s0, { type: "toggleClear" });
    const after = diffDisplayStates(
      toDisplayState(cleared),
      toDisplayState(run(cleared, { type: "next" })),
    );
    expect(after.map((m) => m.type)).toEqual(["SLIDE_CHANGE"]);
    let model = applyMessage(emptyDisplayModel, {
      ...meta(1),
      type: "STATE_SNAPSHOT",
      state: toDisplayState(cleared),
    });
    after.forEach(
      (m, i) => (model = applyMessage(model, { ...meta(2 + i), ...m } as PresentationMessage)),
    );
    expect(model.state).toEqual(toDisplayState(run(cleared, { type: "next" })));
  });
});

describe("church-name footer", () => {
  it("themes saved before the footer existed still load, with the footer off", () => {
    const { footer: _footer, ...old } = DEFAULT_THEME;
    expect(themeSchema.parse(old).footer).toEqual({ enabled: false, align: "center" });
  });

  it("turning the footer on reaches the display as a theme change", async () => {
    const { diffDisplayStates } = await import("@/lib/presentation/sync");
    const s0 = run(withItems(item("a", 1)), { type: "next" });
    const on = { ...DEFAULT_THEME, footer: { enabled: true, align: "left" as const } };
    const messages = diffDisplayStates(
      toDisplayState(s0),
      toDisplayState(run(s0, { type: "setTheme", theme: on })),
    );
    expect(messages).toEqual([{ type: "THEME_CHANGE", theme: on }]);
  });

  it("reserves room for the footer on every screen shape", async () => {
    const { footerMetrics } = await import("@/lib/presentation/themes");
    for (const preset of ASPECT_PRESETS) {
      const m = footerMetrics({ ...DEFAULT_THEME, aspect: preset.aspect });
      expect(m.fontSize).toBeGreaterThanOrEqual(18);
      expect(m.reserve).toBeGreaterThan(m.fontSize);
    }
  });
});
