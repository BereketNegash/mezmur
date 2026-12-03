import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

interface Album {
  titleAm: string;
  titleEn: string;
  year: number | null;
  review?: boolean;
}
interface Artist {
  slug: string;
  nameAm: string;
  nameEn: string;
  kind: string;
  sources: string[];
  albums: Album[];
}

const { artists } = JSON.parse(readFileSync("data/catalog/ethiopian-gospel.json", "utf8")) as {
  artists: Artist[];
};
const ETHIOPIC = /^[ሀ-፿ⶀ-⷟꬀-꬯0-9 .,()-]+$/u;

describe("singer and album catalogue", () => {
  it("has unique, valid slugs", () => {
    const slugs = artists.map((a) => a.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9](?:[a-z0-9-]{0,118}[a-z0-9])?$/);
  });

  it("names singers in Ge'ez script and English, with a known kind", () => {
    for (const a of artists) {
      expect(a.nameAm, a.slug).toMatch(ETHIOPIC);
      expect(a.nameEn.trim(), a.slug).not.toBe("");
      expect(["solo", "group", "choir"]).toContain(a.kind);
    }
  });

  it("says where every singer's details come from", () => {
    for (const a of artists) {
      expect(a.sources.length, a.slug).toBeGreaterThan(0);
      for (const url of a.sources) expect(url, a.slug).toMatch(/^https:\/\//);
    }
  });

  it("lists each album once per singer, in Ge'ez script, with a plausible year", () => {
    for (const a of artists) {
      const titles = a.albums.map((al) => al.titleAm);
      expect(new Set(titles).size, a.slug).toBe(titles.length);
      for (const al of a.albums) {
        expect(al.titleAm, `${a.slug}: ${al.titleEn}`).toMatch(ETHIOPIC);
        if (al.year !== null) expect(al.year).toBeGreaterThanOrEqual(1960);
        if (al.year !== null) expect(al.year).toBeLessThanOrEqual(new Date().getFullYear());
      }
    }
  });

  it("contains names and titles only — never lyrics", () => {
    for (const a of artists)
      for (const al of a.albums) expect(Object.keys(al).sort()).not.toContain("lyrics");
  });
});
