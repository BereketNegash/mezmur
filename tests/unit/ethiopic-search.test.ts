import { describe, expect, it } from "vitest";

import { FOLD_TABLE, matchesQuery, searchKey, searchTokens } from "@/lib/search/ethiopic";

describe("searchKey: homophone folding (Spec §8)", () => {
  it.each([
    ["ሐ family → ሀ", "ሐሑሒሓሔሕሖ", "ሀሁሂሀሄህሆ"],
    ["ኀ family → ሀ", "ኀኁኂኃኄኅኆ", "ሀሁሂሀሄህሆ"],
    ["ሠ family → ሰ (all eight forms)", "ሠሡሢሣሤሥሦሧ", "ሰሱሲሳሴስሶሷ"],
    ["ዐ family → አ", "ዐዑዒዓዔዕዖ", "አኡኢአኤእኦ"],
    ["ፀ family → ጸ", "ፀፁፂፃፄፅፆ", "ጸጹጺጻጼጽጾ"],
    ["4th order ሃ → ሀ", "ሃ", "ሀ"],
    ["4th order ኣ → አ", "ኣ", "አ"],
  ])("%s", (_label, input, expected) => {
    expect(searchKey(input)).toBe(expected);
  });

  it("makes common spelling variants of real words equal", () => {
    expect(searchKey("ሠላም")).toBe(searchKey("ሰላም"));
    expect(searchKey("ኃይል")).toBe(searchKey("ሀይል"));
    expect(searchKey("ሓይል")).toBe(searchKey("ሃይል"));
    expect(searchKey("ዓለም")).toBe(searchKey("አለም"));
    expect(searchKey("ፀጋ")).toBe(searchKey("ጸጋ"));
    expect(searchKey("እግዚአብሔር")).toBe(searchKey("እግዚአብሄር"));
    expect(searchKey("ሀገር")).toBe(searchKey("ሃገር"));
  });

  it("does not fold letters that are pronounced differently", () => {
    expect(searchKey("ሰ")).not.toBe(searchKey("ሸ"));
    expect(searchKey("ቀ")).not.toBe(searchKey("ከ"));
    expect(searchKey("ተ")).not.toBe(searchKey("ጠ"));
    expect(searchKey("ሀ")).not.toBe(searchKey("ኸ"));
  });

  it("never changes characters outside the fold table", () => {
    for (const [from] of FOLD_TABLE) {
      expect(from).toBeGreaterThanOrEqual(0x1200);
      expect(from).toBeLessThanOrEqual(0x137f);
    }
    expect(searchKey("በለመረተቸነከወዘየደገጠጨጰፈፐ")).toBe("በለመረተቸነከወዘየደገጠጨጰፈፐ");
  });
});

describe("searchKey: punctuation, case and whitespace", () => {
  it("strips Ethiopic punctuation", () => {
    expect(searchKey("ሰላም። ጌታ፣ ኢየሱስ፤ ይመስገን፥ ዘምሩ፦ ማን፧ ፡ ፠ ፨")).toBe("ሰላም ጌታ ኢየሱስ ይመስገን ዘምሩ ማን");
  });

  it("strips Latin punctuation and lower-cases", () => {
    expect(searchKey("Holy, Holy — HOLY! (Is the Lord)?")).toBe("holy holy holy is the lord");
  });

  it("removes accents from Latin text", () => {
    expect(searchKey("Café Noël")).toBe("cafe noel");
  });

  it("collapses whitespace and line breaks", () => {
    expect(searchKey("  ሰላም \n\n\t ጌታ  ")).toBe("ሰላም ጌታ");
  });

  it("keeps digits and Ethiopic numerals", () => {
    expect(searchKey("መዝሙር ፩ 23")).toBe("መዝሙር ፩ 23");
  });

  it("handles empty input", () => {
    expect(searchKey("")).toBe("");
    expect(searchKey(null)).toBe("");
    expect(searchKey("።፣ ...")).toBe("");
  });

  it("is idempotent", () => {
    const once = searchKey("ፀጋው ሓያል ነው፣ ሠላም ለዓለም። Café YESUS");
    expect(once).toBe("ጸጋው ሀያል ነው ሰላም ለአለም cafe yesus");
    expect(searchKey(once)).toBe(once);
  });
});

describe("matching", () => {
  const lyrics = "ዓለም ሁሉ ይስማ፣ ይህ የማሳያ አዝማች ነው\nሐሴት ይሁን በዚህ ቤት";

  it("finds a partial line with a homophone variant", () => {
    expect(matchesQuery(lyrics, "አለም ሁሉ")).toBe(true);
    expect(matchesQuery(lyrics, "ሃሴት ይሁን")).toBe(true);
  });

  it("finds partial words", () => {
    expect(matchesQuery(lyrics, "ይስ")).toBe(true);
  });

  it("matches words in any order and across lines", () => {
    expect(matchesQuery(lyrics, "ቤት አለም")).toBe(true);
  });

  it("requires every word", () => {
    expect(matchesQuery(lyrics, "አለም ጌታ")).toBe(false);
  });

  it("works for mixed Amharic and English", () => {
    expect(matchesQuery("Demo Song 1 / ማሳያ መዝሙር ፩", "demo ማሳያ")).toBe(true);
    expect(matchesQuery("yesus geta", "Yesus Geta")).toBe(true);
  });

  it("tokenizes queries without duplicates", () => {
    expect(searchTokens("ሰላም ሠላም ጌታ")).toEqual(["ሰላም", "ጌታ"]);
    expect(searchTokens("  ")).toEqual([]);
  });
});
