import { describe, expect, it } from "vitest";

import { songSchema, toSavePayload } from "@/lib/validation/song";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const base = {
  id: id(1),
  organizationId: id(2),
  titleAm: "ማሳያ",
  sections: [{ id: id(10), type: "verse" as const, number: 1, lyrics: "line" }],
};

describe("songSchema", () => {
  it("accepts a minimal song and fills defaults", () => {
    const song = songSchema.parse(base);
    expect(song).toMatchObject({
      language: "am",
      rightsStatus: "unknown",
      arrangement: [],
      artistIds: [],
    });
  });

  it("requires a title", () => {
    const result = songSchema.safeParse({ ...base, titleAm: "   " });
    expect(result.error?.issues[0]?.message).toBe("titleRequired");
  });

  it("normalizes text to NFC and line endings to \\n, without other changes", () => {
    const song = songSchema.parse({
      ...base,
      titleAm: "Café",
      sections: [{ ...base.sections[0], lyrics: "a  \r\nb\rc" }],
    });
    expect(song.titleAm).toBe("Café");
    expect(song.sections[0]!.lyrics).toBe("a  \nb\nc");
  });

  it("rejects arrangements that reference unknown sections", () => {
    const result = songSchema.safeParse({ ...base, arrangement: [id(10), id(99)] });
    expect(result.error?.issues[0]?.message).toBe("arrangementInvalid");
  });

  it("allows repeats in the arrangement", () => {
    expect(songSchema.safeParse({ ...base, arrangement: [id(10), id(10)] }).success).toBe(true);
  });

  it("rejects duplicate section ids", () => {
    const result = songSchema.safeParse({
      ...base,
      sections: [base.sections[0], base.sections[0]],
    });
    expect(result.error?.issues[0]?.message).toBe("duplicateSectionIds");
  });

  it("rejects unknown languages, rights and section types", () => {
    expect(songSchema.safeParse({ ...base, language: "fr" }).success).toBe(false);
    expect(songSchema.safeParse({ ...base, rightsStatus: "mine" }).success).toBe(false);
    expect(
      songSchema.safeParse({ ...base, sections: [{ ...base.sections[0], type: "solo" }] }).success,
    ).toBe(false);
  });

  it("maps to the save_song payload", () => {
    const payload = toSavePayload(songSchema.parse({ ...base, arrangement: [id(10)] }));
    expect(payload).toMatchObject({
      id: id(1),
      organization_id: id(2),
      title_am: "ማሳያ",
      sections: [{ id: id(10), type: "verse", label: "", number: 1, lyrics: "line" }],
      arrangement: [id(10)],
    });
  });
});
