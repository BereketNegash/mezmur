import { describe, expect, it } from "vitest";

import { isPlainOrder, parseLabel, parseNumber, parsePastedLyrics } from "@/lib/songs/paste-import";

const summary = (raw: string) => {
  const result = parsePastedLyrics(raw);
  return {
    sections: result.sections.map((s) => `${s.type}${s.number ?? ""}:${s.lyrics.split("\n")[0]}`),
    order: result.order,
  };
};

describe("parseNumber", () => {
  it.each([
    ["1", 1],
    ["12", 12],
    ["፩", 1],
    ["፫", 3],
    ["፲", 10],
    ["፲፪", 12],
    ["", null],
    ["abc", null],
    ["123", null],
  ])("%s → %s", (input, expected) => {
    expect(parseNumber(input)).toBe(expected);
  });
});

describe("parseLabel", () => {
  it.each([
    ["Verse 1", { type: "verse", number: 1, repeat: 1 }],
    ["VERSE 2:", { type: "verse", number: 2, repeat: 1 }],
    ["v3", { type: "verse", number: 3, repeat: 1 }],
    ["[Chorus]", { type: "chorus", number: null, repeat: 1 }],
    ["(Chorus)", { type: "chorus", number: null, repeat: 1 }],
    ["Chorus x2", { type: "chorus", number: null, repeat: 2 }],
    ["Chorus (x3)", { type: "chorus", number: null, repeat: 3 }],
    ["Chorus 2x", { type: "chorus", number: null, repeat: 2 }],
    ["Pre-Chorus", { type: "pre_chorus", number: null, repeat: 1 }],
    ["Bridge", { type: "bridge", number: null, repeat: 1 }],
    ["Intro", { type: "intro", number: null, repeat: 1 }],
    ["Ending", { type: "outro", number: null, repeat: 1 }],
    ["Tag", { type: "tag", number: null, repeat: 1 }],
    ["Refrain", { type: "refrain", number: null, repeat: 1 }],
    ["አዝማች", { type: "chorus", number: null, repeat: 1 }],
    ["አዝማች፦", { type: "chorus", number: null, repeat: 1 }],
    ["አዝ", { type: "chorus", number: null, repeat: 1 }],
    ["አዝማች 2 ጊዜ", { type: "chorus", number: null, repeat: 2 }],
    ["ቁጥር ፩", { type: "verse", number: 1, repeat: 1 }],
    ["ቁጥር 2", { type: "verse", number: 2, repeat: 1 }],
    ["ስንኝ ፫", { type: "verse", number: 3, repeat: 1 }],
    ["ድልድይ", { type: "bridge", number: null, repeat: 1 }],
    ["መግቢያ", { type: "intro", number: null, repeat: 1 }],
    ["መዝጊያ", { type: "outro", number: null, repeat: 1 }],
    ["ቅድመ አዝማች", { type: "pre_chorus", number: null, repeat: 1 }],
  ])("%s", (line, expected) => {
    expect(parseLabel(line)).toEqual(expected);
  });

  it.each(["Chorus of angels sing", "ሰላም ለአዝማች", "verses", "ኢየሱስ ጌታ ነው", "V is for victory"])(
    "is not fooled by lyric line %s",
    (line) => {
      expect(parseLabel(line)).toBeNull();
    },
  );
});

describe("parsePastedLyrics", () => {
  it("splits on blank lines into numbered verses", () => {
    expect(summary("ሀ መስመር\nለ መስመር\n\nመ መስመር\nረ መስመር")).toEqual({
      sections: ["verse1:ሀ መስመር", "verse2:መ መስመር"],
      order: [0, 1],
    });
  });

  it("uses English labels", () => {
    const raw = "Verse 1\nline a\nline b\n\nChorus\nchorus line\n\nVerse 2\nline c";
    expect(summary(raw)).toEqual({
      sections: ["verse1:line a", "chorus:chorus line", "verse2:line c"],
      order: [0, 1, 2],
    });
  });

  it("uses Amharic labels and Ethiopic numerals", () => {
    const raw = "ቁጥር ፩\nየመጀመሪያው መስመር\n\nአዝማች፦\nየአዝማቹ መስመር\n\nቁጥር ፪\nሁለተኛው ቁጥር";
    expect(summary(raw)).toEqual({
      sections: ["verse1:የመጀመሪያው መስመር", "chorus:የአዝማቹ መስመር", "verse2:ሁለተኛው ቁጥር"],
      order: [0, 1, 2],
    });
  });

  it("treats a label on its own as a repeat, without copying lyrics", () => {
    const raw =
      "Verse 1\nfirst verse\n\nChorus\nchorus line\n\nVerse 2\nsecond verse\n\nChorus\n\nChorus";
    const result = parsePastedLyrics(raw);
    expect(result.sections).toHaveLength(3);
    expect(result.order).toEqual([0, 1, 2, 1, 1]);
    expect(isPlainOrder(result)).toBe(false);
  });

  it("applies repeat counts", () => {
    const raw = "Chorus x2\nchorus line\n\nVerse 1\nfirst verse\n\nአዝማች 3 ጊዜ";
    expect(parsePastedLyrics(raw).order).toEqual([0, 0, 1, 0, 0, 0]);
  });

  it("detects a repeated unlabelled block as the chorus", () => {
    const raw = "first verse\n\nthe chorus\nsecond line\n\nsecond verse\n\nthe chorus\nsecond line";
    expect(summary(raw)).toEqual({
      sections: ["verse1:first verse", "chorus:the chorus", "verse2:second verse"],
      order: [0, 1, 2, 1],
    });
  });

  it("starts a new section at a label even without a blank line", () => {
    const raw = "Verse 1\nv1 line\nChorus\nc line";
    expect(summary(raw).sections).toEqual(["verse1:v1 line", "chorus:c line"]);
  });

  it("reads inline labels", () => {
    expect(summary("Chorus: holy holy\nsecond\n\nአዝማች፦ ቅዱስ\nሁለተኛ").sections).toEqual([
      "chorus:holy holy",
      "chorus:ቅዱስ",
    ]);
  });

  it("reads numbered stanzas", () => {
    expect(summary("1. first line\nmore\n\n2. second\n\n፫. third").sections).toEqual([
      "verse1:first line",
      "verse2:second",
      "verse3:third",
    ]);
  });

  it("keeps manual slide breaks inside a section, drops standalone ones", () => {
    const result = parsePastedLyrics("line 1\nline 2\n---\nline 3\n\n---\n\nnext");
    expect(result.sections.map((s) => s.lyrics)).toEqual(["line 1\nline 2\n---\nline 3", "next"]);
  });

  it("keeps the text exactly, apart from line endings and trailing spaces", () => {
    const result = parsePastedLyrics("﻿ሰላም፣  ለሁላችሁ   \r\n  ጌታ ይመስገን።\r\n");
    expect(result.sections[0]!.lyrics).toBe("ሰላም፣  ለሁላችሁ\n  ጌታ ይመስገን።".trim());
  });

  it("normalizes to NFC", () => {
    const decomposed = "Café";
    expect(parsePastedLyrics(decomposed).sections[0]!.lyrics).toBe("Café");
  });

  it("numbers verses around explicitly numbered ones", () => {
    expect(summary("Verse 2\nb\n\nloose a\n\nloose c").sections).toEqual([
      "verse2:b",
      "verse1:loose a",
      "verse3:loose c",
    ]);
  });

  it("handles empty and whitespace-only input", () => {
    expect(parsePastedLyrics("")).toEqual({ sections: [], order: [] });
    expect(parsePastedLyrics("\n\n  \n")).toEqual({ sections: [], order: [] });
  });

  it("ignores a repeat label before the section exists", () => {
    expect(parsePastedLyrics("Chorus\n\nVerse 1\nfirst verse").order).toEqual([0]);
  });
});
