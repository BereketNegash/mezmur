import { describe, expect, it } from "vitest";

import {
  cleanSequence,
  defaultSequence,
  describeSequence,
  expandArrangement,
  isDefaultOrder,
  moveItem,
} from "@/lib/songs/arrangement";
import { renumberVerses, sectionShortCode, type SectionLike } from "@/lib/songs/sections";

const sections: SectionLike[] = [
  { id: "v1", type: "verse", number: 1 },
  { id: "c", type: "chorus", number: null },
  { id: "v2", type: "verse", number: 2 },
  { id: "b", type: "bridge", number: null },
];

describe("arrangements", () => {
  it("falls back to section order", () => {
    expect(expandArrangement(sections, null).map((s) => s.id)).toEqual(["v1", "c", "v2", "b"]);
    expect(expandArrangement(sections, []).map((s) => s.id)).toEqual(["v1", "c", "v2", "b"]);
  });

  it("expands repeats without copying sections", () => {
    const order = ["v1", "c", "v2", "c", "b", "c", "c"];
    const expanded = expandArrangement(sections, order);
    expect(expanded.map((s) => s.id)).toEqual(order);
    expect(expanded[1]).toBe(expanded[3]);
    expect(describeSequence(sections, order)).toBe("V1 C V2 C B C C");
  });

  it("drops ids of deleted sections", () => {
    expect(cleanSequence(["v1", "gone", "c"], sections)).toEqual(["v1", "c"]);
    expect(expandArrangement(sections, ["gone"]).map((s) => s.id)).toEqual(["v1", "c", "v2", "b"]);
  });

  it("recognises the plain order", () => {
    expect(isDefaultOrder([], sections)).toBe(true);
    expect(isDefaultOrder(defaultSequence(sections), sections)).toBe(true);
    expect(isDefaultOrder(["v1", "c", "v2", "c"], sections)).toBe(false);
  });

  it("moves items", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b"], 0, 5)).toEqual(["a", "b"]);
  });
});

describe("sections", () => {
  it("short codes", () => {
    expect(sections.map(sectionShortCode)).toEqual(["V1", "C", "V2", "B"]);
    expect(sectionShortCode({ type: "pre_chorus", number: null })).toBe("PC");
  });

  it("renumbers verses in order", () => {
    const shuffled: SectionLike[] = [sections[2]!, sections[1]!, sections[0]!];
    expect(renumberVerses(shuffled).map(sectionShortCode)).toEqual(["V1", "C", "V2"]);
  });
});
