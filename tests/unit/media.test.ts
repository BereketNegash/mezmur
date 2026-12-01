import { describe, expect, it } from "vitest";

import { checkUpload, sniffMediaType } from "@/lib/media/validate";
import { diffDisplayStates } from "@/lib/presentation/sync";
import {
  initialPresenterState,
  presenterReducer,
  themeFor,
  toDisplayState,
  type PresenterItem,
} from "@/lib/presentation/presenter";
import { resolveTheme, themeForStorage } from "@/lib/presentation/resolve";
import { displayStateSchema, themeSchema, type Theme } from "@/lib/presentation/schema";
import { DEFAULT_THEME } from "@/lib/presentation/themes";
import { buildTextSlides } from "@/lib/slides/engine";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(
    parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)),
  );
const pad = (b: Uint8Array) => {
  const out = new Uint8Array(64);
  out.set(b.subarray(0, 64));
  return out;
};

describe("magic bytes", () => {
  it("recognises the allowed image and video types", () => {
    expect(sniffMediaType(pad(bytes([0xff, 0xd8, 0xff, 0xe0])))).toBe("image/jpeg");
    expect(sniffMediaType(pad(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))).toBe(
      "image/png",
    );
    expect(sniffMediaType(pad(bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 ")))).toBe("image/webp");
    expect(sniffMediaType(pad(bytes([0, 0, 0, 0x20], "ftypisom")))).toBe("video/mp4");
    expect(
      sniffMediaType(pad(bytes([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84], "webm"))),
    ).toBe("video/webm");
  });

  it("rejects everything else, whatever the file is called", () => {
    expect(sniffMediaType(pad(bytes("<html><script>")))).toBeNull();
    expect(sniffMediaType(pad(bytes("GIF89a")))).toBeNull();
    expect(sniffMediaType(pad(bytes("%PDF-1.7")))).toBeNull();
    expect(sniffMediaType(pad(bytes([0, 0, 0, 0x14], "ftypqt  ")))).toBeNull(); // QuickTime
    expect(sniffMediaType(pad(bytes([0x1a, 0x45, 0xdf, 0xa3], "matroska")))).toBeNull();
  });
});

describe("upload limits", () => {
  const limits = { imageBytes: 5_000_000, videoBytes: 50_000_000, videoBackgrounds: true };

  it("caps images and videos separately", () => {
    expect(checkUpload("image/png", 4_000_000, "background", limits)).toBeNull();
    expect(checkUpload("image/png", 6_000_000, "background", limits)).toBe("tooBig");
    expect(checkUpload("video/mp4", 40_000_000, "background", limits)).toBeNull();
    expect(checkUpload("video/mp4", 60_000_000, "background", limits)).toBe("tooBig");
    expect(checkUpload("image/png", 0, "background", limits)).toBe("tooBig");
  });

  it("allows only images for the logo, and videos only when the plan includes them", () => {
    expect(checkUpload("video/mp4", 1000, "logo", limits)).toBe("type");
    expect(checkUpload("text/html", 10, "background", limits)).toBe("type");
    expect(
      checkUpload("video/webm", 1000, "background", { ...limits, videoBackgrounds: false }),
    ).toBe("videoNotIncluded");
  });
});

const uploadTheme = (fallback?: string): Theme => ({
  ...DEFAULT_THEME,
  background: {
    ...DEFAULT_THEME.background,
    id: "upload:00000000-0000-4000-8000-000000000001",
    fallback,
  },
});

describe("uploaded backgrounds in themes", () => {
  const upload = {
    ref: "upload:00000000-0000-4000-8000-000000000001",
    kind: "video" as const,
    url: "https://example.test/signed/bg.mp4?token=abc",
  };

  it("adds the current signed URL while presenting, and never saves it", () => {
    const resolved = resolveTheme(uploadTheme("golden-glow"), [upload]);
    expect(resolved.background).toMatchObject({ src: upload.url, kind: "video" });
    expect(themeSchema.safeParse(resolved).success).toBe(true);
    const stored = themeForStorage(resolved);
    expect(stored.background.src).toBeUndefined();
    expect(stored.background.kind).toBeUndefined();
    expect(stored.background.fallback).toBe("golden-glow");
  });

  it("falls back to a built-in background when the upload is gone", () => {
    expect(resolveTheme(uploadTheme("golden-glow"), []).background.id).toBe("golden-glow");
    expect(resolveTheme(uploadTheme(), []).background.id).toBe("midnight-blue");
  });

  it("accepts offline copies by their saved path, and nothing else", () => {
    const at = (src: string) =>
      themeSchema.safeParse({ ...uploadTheme(), background: { ...uploadTheme().background, src } })
        .success;
    expect(at("/offline-media/abc-def.png")).toBe(true);
    expect(at("/offline-media/../secret")).toBe(false);
    expect(at("/offline-media/.hidden")).toBe(false);
    expect(at("/somewhere/else.png")).toBe(false);
  });

  it("only accepts web URLs for backgrounds and logos", () => {
    const bad = {
      ...uploadTheme(),
      background: { ...uploadTheme().background, src: "javascript:alert(1)" },
    };
    expect(themeSchema.safeParse(bad).success).toBe(false);
  });
});

describe("theme per service item", () => {
  const custom: Theme = {
    ...DEFAULT_THEME,
    background: { ...DEFAULT_THEME.background, id: "golden-glow" },
  };
  const item = (id: string, themeOverride: Theme | null): PresenterItem => ({
    id,
    songId: "",
    kind: "announcement",
    title: id,
    titleEn: null,
    lang: "am",
    themeOverride,
    slides: buildTextSlides(id, `text ${id}`),
  });

  it("uses an item's theme only while that item is live", () => {
    let state = initialPresenterState(DEFAULT_THEME, "ቤተ ክርስቲያን", [
      item("a", null),
      item("b", custom),
    ]);
    state = presenterReducer(state, { type: "goLive", cursor: { item: 0, slide: 0 } });
    expect(toDisplayState(state).theme.background.id).toBe(DEFAULT_THEME.background.id);
    state = presenterReducer(state, { type: "next" });
    expect(toDisplayState(state).theme.background.id).toBe("golden-glow");
    expect(themeFor(state, { item: 0, slide: 0 }).background.id).toBe(DEFAULT_THEME.background.id);
  });

  it("sends the logo with the state, and a new logo resends everything", () => {
    const state = initialPresenterState(
      DEFAULT_THEME,
      "ቤተ ክርስቲያን",
      [],
      "https://example.test/logo.png",
    );
    const display = toDisplayState(state);
    expect(displayStateSchema.parse(display).logoUrl).toBe("https://example.test/logo.png");
    expect(diffDisplayStates(display, { ...display, logoUrl: null })[0]?.type).toBe(
      "STATE_SNAPSHOT",
    );
  });
});
