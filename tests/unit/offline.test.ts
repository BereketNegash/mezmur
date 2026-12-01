import { describe, expect, it } from "vitest";

import type { StudioMedia } from "@/lib/media/queries";
import { offlineTarget } from "@/lib/offline/constants";
import {
  assetKind,
  extractAssetUrls,
  extractCssUrls,
  isStale,
  neededUploads,
  offlineMedia,
  storageFileName,
} from "@/lib/offline/package";
import { DEFAULT_THEME } from "@/lib/presentation/themes";

const SERVICE = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

describe("offline fallbacks", () => {
  it("sends each page to its offline version", () => {
    expect(offlineTarget(`/studio/${SERVICE}`)).toBe(`/studio/offline?service=${SERVICE}`);
    expect(offlineTarget("/display/abc123XYZ_-")).toBe("/display/offline?session=abc123XYZ_-");
    expect(offlineTarget("/am/services")).toBe("/studio/offline");
    expect(offlineTarget("/studio/quick")).toBe("/studio/offline");
    expect(offlineTarget("/display/offline")).toBe("/studio/offline");
  });
});

describe("finding the files a page needs", () => {
  it("collects build files from tags and from the escaped inline payload", () => {
    const html = `
      <link rel="stylesheet" href="/_next/static/chunks/app.css" data-precedence="next"/>
      <script src="/_next/static/chunks/main-abc.js" async></script>
      <script>self.__next_f.push([1,"2:I[123,[\\"/_next/static/chunks/studio-def.js\\"],\\"Studio\\"]"])</script>
      <link rel="preload" href="/_next/static/media/font.woff2" as="font"/>
      <script src="/_next/static/chunks/main-abc.js.map"></script>`;
    expect(extractAssetUrls(html).sort()).toEqual([
      "/_next/static/chunks/app.css",
      "/_next/static/chunks/main-abc.js",
      "/_next/static/chunks/studio-def.js",
      "/_next/static/media/font.woff2",
    ]);
  });

  it("finds fonts in a stylesheet, relative or absolute, ignoring data URLs and other sites", () => {
    const css = `@font-face{src:url(../media/ethiopic.woff2) format("woff2")}
      .a{background:url("/_next/static/media/x.png")}
      .b{background:url(data:image/png;base64,AAAA)}
      .c{background:url(https://example.com/y.png)}`;
    expect(extractCssUrls(css, "/_next/static/chunks/app.css").sort()).toEqual([
      "/_next/static/media/ethiopic.woff2",
      "/_next/static/media/x.png",
    ]);
  });

  it("names asset kinds", () => {
    expect(assetKind("/a.js")).toBe("script");
    expect(assetKind("/a.css")).toBe("style");
    expect(assetKind("/a.woff2")).toBe("font");
    expect(assetKind("/a.png")).toBe("image");
  });
});

describe("offline media", () => {
  const upload = (id: string) => ({
    ref: `upload:${id}`,
    id,
    name: id,
    kind: "image" as const,
    url: `https://db.example/storage/v1/object/sign/org-media/org/backgrounds/${id}.png?token=t`,
    fileSize: 10,
  });
  const media: StudioMedia = {
    uploads: [upload("a"), upload("b"), upload("c"), upload("d")],
    favorites: ["upload:b", "midnight-blue"],
    themes: [
      {
        id: "t1",
        name: "T",
        theme: { ...DEFAULT_THEME, background: { ...DEFAULT_THEME.background, id: "upload:a" } },
      },
    ],
    defaultThemeId: null,
    logoUrl: "https://db.example/storage/v1/object/sign/org-media/org/logo/l.png?token=t",
    usage: { used: 40, limit: 100 },
    limits: { imageBytes: 1, videoBytes: 1, videoBackgrounds: true },
  };

  it("downloads only backgrounds the service may show", () => {
    const ids = neededUploads(media, [], "upload:c").map((u) => u.id);
    expect(ids.sort()).toEqual(["a", "b", "c"]);
  });

  it("points the offline studio at the saved copies", () => {
    const off = offlineMedia(media, neededUploads(media, [], null), "/offline-media/logo-l.png");
    expect(off.uploads.map((u) => u.url)).toEqual([
      "/offline-media/a-a.png",
      "/offline-media/b-b.png",
    ]);
    expect(off.logoUrl).toBe("/offline-media/logo-l.png");
    expect(storageFileName(media.logoUrl!)).toBe("l.png");
  });

  it("notices when a service changed after it was downloaded", () => {
    const pkg = { serviceUpdatedAt: "2026-12-06T08:00:00.000Z" };
    expect(isStale(pkg, "2026-12-06T08:00:00.000Z")).toBe(false);
    expect(isStale(pkg, "2026-12-06T09:30:00.000Z")).toBe(true);
  });
});
