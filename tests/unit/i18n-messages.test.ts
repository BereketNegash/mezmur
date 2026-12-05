import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { routing } from "@/i18n/routing";
import { localeDirection } from "@/lib/i18n/direction";

type Tree = { [key: string]: string | Tree };

function load(locale: string): Tree {
  return JSON.parse(
    readFileSync(resolve(process.cwd(), `messages/${locale}.json`), "utf8"),
  ) as Tree;
}

function flatten(tree: Tree, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out[path] = value;
    else Object.assign(out, flatten(value, path));
  }
  return out;
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("message catalogues", () => {
  const catalogues = Object.fromEntries(routing.locales.map((l) => [l, flatten(load(l))]));
  const en = catalogues.en!;

  it.each(routing.locales)("%s has exactly the same keys as en", (locale) => {
    expect(Object.keys(catalogues[locale]!).sort()).toEqual(Object.keys(en).sort());
  });

  it.each(routing.locales)("%s has no empty strings", (locale) => {
    const empty = Object.entries(catalogues[locale]!).filter(([, v]) => v.trim() === "");
    expect(empty).toEqual([]);
  });

  it("uses the same ICU placeholders in every locale", () => {
    for (const [key, value] of Object.entries(en)) {
      for (const locale of routing.locales) {
        expect(placeholders(catalogues[locale]![key]!), `${locale}:${key}`).toEqual(
          placeholders(value),
        );
      }
    }
  });

  it("Amharic strings are actually Amharic (Ethiopic script), apart from proper names", () => {
    const am = catalogues.am!;
    const allowedLatin = new Set([
      "common.languages.en",
      "song.bpm",
      "song.copyright",
      // The homepage's projector demo shows a bilingual slide: its subtitle line is English
      // in both languages, as it would be on a real two-language slide.
      "home.demo.slide1en",
      "home.demo.slide2en",
      "home.demo.slide3en",
    ]);
    const latinOnly = Object.entries(am).filter(
      ([key, value]) => !allowedLatin.has(key) && !/[ሀ-᎟ⶀ-⷟]/.test(value),
    );
    expect(latinOnly).toEqual([]);
  });
});

describe("text direction", () => {
  it("Amharic and English are left-to-right", () => {
    expect(localeDirection("am")).toBe("ltr");
    expect(localeDirection("en")).toBe("ltr");
  });
});
