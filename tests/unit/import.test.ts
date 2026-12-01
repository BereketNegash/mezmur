import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { blocking, toCandidates, toSongInput } from "@/lib/import/candidates";
import {
  decodeEntities,
  decodeText,
  docxBlocks,
  extractFile,
  looksLikeLegacyFont,
  slideBlocks,
  slideOrder,
  textBlocks,
  type ImportSource,
} from "@/lib/import/extract";
import { chooseMode, cleanTitle, splitSource } from "@/lib/import/split";
import { songSchema } from "@/lib/validation/song";

// All lyrics below are original placeholder text written for these tests.

// Bytes from Node's encoder: jsdom's TextEncoder returns arrays from another realm, which
// fflate's `instanceof Uint8Array` checks reject (real browsers have a single realm).
const strToU8 = (text: string) => new Uint8Array(Buffer.from(text, "utf8"));
const paste = (text: string): ImportSource => ({
  name: "Pasted",
  kind: "paste",
  blocks: textBlocks(text),
  legacyFont: false,
});

const para = (text: string, style?: string) =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const docXml = (body: string, fonts = "") =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="x"><w:body>${fonts}${body}</w:body></w:document>`;

const slideXml = (title: string | null, lines: string[]) =>
  `<p:sld><p:cSld><p:spTree>${
    title === null
      ? ""
      : `<p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>${title}</a:t></a:r></a:p></p:txBody></p:sp>`
  }<p:sp><p:nvSpPr><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:txBody>${lines
    .map((l) => `<a:p><a:r><a:t>${l}</a:t></a:r></a:p>`)
    .join(
      "",
    )}</p:txBody></p:sp><p:sp><p:nvSpPr><p:nvPr><p:ph type="sldNum"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>7</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`;

describe("reading files", () => {
  it("decodes UTF-8 and UTF-16 text, and refuses other encodings", () => {
    expect(decodeText(strToU8("ሰላም"))).toBe("ሰላም");
    const utf16 = new Uint8Array([0xff, 0xfe, 0x30, 0x12]); // BOM + "ሰ" (U+1230)
    expect(decodeText(utf16)).toBe("ሰ");
    expect(decodeText(new Uint8Array([0xc3, 0x28]))).toBeNull();
  });

  it("decodes XML entities", () => {
    expect(decodeEntities("a &amp; b &lt;c&gt; &#4608; &#x1200;")).toBe("a & b <c> ሀ ሀ");
  });

  it("reads Word paragraphs, headings, line breaks and page breaks", () => {
    const { blocks } = docxBlocks(
      docXml(
        para("የመጀመሪያ መዝሙር", "Heading1") +
          `<w:p><w:r><w:t>መስመር አንድ</w:t><w:br/><w:t>መስመር ሁለት</w:t></w:r></w:p>` +
          `<w:p/>` +
          `<w:p><w:r><w:br w:type="page"/></w:r></w:p>` +
          para("ርዕስ", "Title") +
          `<w:p><w:r><w:delText>deleted</w:delText><w:t>ቀሪ</w:t></w:r></w:p>`,
      ),
    );
    expect(blocks).toEqual([
      { type: "line", text: "የመጀመሪያ መዝሙር", heading: true },
      { type: "line", text: "መስመር አንድ" },
      { type: "line", text: "መስመር ሁለት" },
      { type: "blank" },
      { type: "page" },
      { type: "line", text: "ርዕስ", heading: true },
      { type: "line", text: "ቀሪ" },
    ]);
  });

  it("reads slide titles and text, skipping slide numbers", () => {
    expect(slideBlocks(slideXml("የሙከራ ርዕስ", ["አንድ", "ሁለት"])).blocks).toEqual([
      { type: "line", text: "የሙከራ ርዕስ", heading: true },
      { type: "line", text: "አንድ" },
      { type: "line", text: "ሁለት" },
      { type: "slide" },
    ]);
  });

  it("orders slides by the presentation, not by file name", () => {
    const pres = `<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId3"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst></p:presentation>`;
    const rels = `<Relationships><Relationship Id="rId2" Type="slide" Target="slides/slide1.xml"/><Relationship Target="slides/slide2.xml" Id="rId3" Type="slide"/></Relationships>`;
    const files = ["ppt/slides/slide1.xml", "ppt/slides/slide2.xml"];
    expect(slideOrder(pres, rels, files)).toEqual([
      "ppt/slides/slide2.xml",
      "ppt/slides/slide1.xml",
    ]);
    expect(slideOrder(undefined, undefined, [...files].reverse())).toEqual(files);
  });

  it("reads real .docx and .pptx archives and checks the bytes, not the name", () => {
    const docx = zipSync({
      "word/document.xml": strToU8(docXml(para("ርዕስ", "Heading1") + para("መስመር"))),
    });
    const doc = extractFile("Songs.docx", docx);
    expect(doc.ok && doc.source.blocks).toEqual([
      { type: "line", text: "ርዕስ", heading: true },
      { type: "line", text: "መስመር" },
    ]);
    const pptx = zipSync({
      "ppt/slides/slide1.xml": strToU8(slideXml("ርዕስ", ["መስመር"])),
      "ppt/slides/slide2.xml": strToU8(slideXml(null, ["ሌላ"])),
    });
    const deck = extractFile("Song.pptx", pptx);
    expect(deck.ok && deck.source.blocks.filter((b) => b.type === "line")).toHaveLength(3);

    expect(extractFile("old.doc", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0]))).toEqual({
      ok: false,
      error: "oldFormat",
    });
    expect(extractFile("scan.docx", strToU8("%PDF-1.7"))).toEqual({ ok: false, error: "pdf" });
    expect(extractFile("song.docx", strToU8("not a zip"))).toEqual({
      ok: false,
      error: "unsupported",
    });
    expect(extractFile("broken.docx", new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]))).toEqual({
      ok: false,
      error: "unreadable",
    });
    expect(extractFile("image.png", new Uint8Array([0x89, 0x50]))).toEqual({
      ok: false,
      error: "unsupported",
    });
  });

  it("warns about old non-Unicode Amharic fonts only when the text isn't Ethiopic", () => {
    const garbled = textBlocks("ይህ " + "kxU ymSgN xGz!xB¾R ".repeat(4));
    expect(looksLikeLegacyFont(["VG2 Main"], garbled)).toBe(true);
    expect(looksLikeLegacyFont(["Power Geez Unicode1"], garbled)).toBe(false);
    expect(looksLikeLegacyFont(["VG2 Main"], textBlocks("ይህ ትክክለኛ የአማርኛ ጽሑፍ ነው ".repeat(4)))).toBe(
      false,
    );
  });
});

describe("splitting into songs", () => {
  it("uses two empty lines between pasted songs; a lone first line is the title", () => {
    const src = paste("መዝሙር አንድ\n\nመስመር ሀ\nመስመር ለ\n\n\nመዝሙር ሁለት\n\nመስመር ሐ");
    expect(chooseMode(src)).toBe("gaps");
    expect(splitSource(src, "auto")).toEqual([
      { source: "Pasted", title: "መዝሙር አንድ", body: "መስመር ሀ\nመስመር ለ" },
      { source: "Pasted", title: "መዝሙር ሁለት", body: "መስመር ሐ" },
    ]);
  });

  it("a song without a separate title is known by its first line", () => {
    expect(splitSource(paste("የመጀመሪያው መስመር\nሁለተኛው መስመር"), "one")).toEqual([
      { source: "Pasted", title: "የመጀመሪያው መስመር", body: "የመጀመሪያው መስመር\nሁለተኛው መስመር" },
    ]);
  });

  it("=== always separates songs", () => {
    const songs = splitSource(paste("ሀ\n\nመስመር\n===\nለ\n\nመስመር"), "auto");
    expect(songs.map((s) => s.title)).toEqual(["ሀ", "ለ"]);
  });

  it("numbered hymnals: increasing numbers become song titles", () => {
    const text = [1, 2, 3, 4, 5].map((n) => `${n}. መዝሙር ${n}\nመስመር ${n}ሀ\nመስመር ${n}ለ`).join("\n\n");
    const src = paste(text);
    expect(chooseMode(src)).toBe("numbered");
    const songs = splitSource(src, "auto");
    expect(songs).toHaveLength(5);
    expect(songs[2]).toEqual({ source: "Pasted", title: "መዝሙር 3", body: "መስመር 3ሀ\nመስመር 3ለ" });
  });

  it("verse numbers inside songs are not mistaken for song numbers", () => {
    const one = "መዝሙር\n\n1. ቁጥር አንድ\nመስመር\n\n2. ቁጥር ሁለት\nመስመር";
    expect(chooseMode(paste(`${one}\n\n\n${one}`))).toBe("gaps");
  });

  it("Word headings start songs; section-label headings stay in the lyrics", () => {
    const src: ImportSource = {
      name: "Songs.docx",
      kind: "docx",
      legacyFont: false,
      blocks: docxBlocks(
        docXml(
          para("12. የመጀመሪያው", "Heading1") +
            para("አዝማች", "Heading2") +
            para("መስመር አንድ") +
            para("ሁለተኛው", "Heading1") +
            para("መስመር ሁለት"),
        ),
      ).blocks,
    };
    expect(chooseMode(src)).toBe("headings");
    expect(splitSource(src, "auto")).toEqual([
      { source: "Songs.docx", title: "የመጀመሪያው", body: "አዝማች\nመስመር አንድ" },
      { source: "Songs.docx", title: "ሁለተኛው", body: "መስመር ሁለት" },
    ]);
  });

  it("a slide deck is one song; a title repeated on every slide is not a new song", () => {
    const blocks = [
      ...slideBlocks(slideXml("የሙከራ መዝሙር", ["ስንኝ አንድ"])).blocks,
      ...slideBlocks(slideXml("የሙከራ መዝሙር", ["ስንኝ ሁለት"])).blocks,
    ];
    const src: ImportSource = { name: "Deck.pptx", kind: "pptx", blocks, legacyFont: false };
    expect(chooseMode(src)).toBe("one");
    expect(splitSource(src, "auto")).toEqual([
      { source: "Deck.pptx", title: "የሙከራ መዝሙር", body: "ስንኝ አንድ\n\nስንኝ ሁለት" },
    ]);
  });

  it("a whole file without a title uses the file name", () => {
    const src: ImportSource = {
      name: "ተስፋ.txt",
      kind: "txt",
      legacyFont: false,
      blocks: textBlocks("ቁጥር 1\nመስመር\n\nአዝማች\nሌላ መስመር"),
    };
    expect(splitSource(src, "auto")[0]?.title).toBe("ተስፋ");
  });

  it("cleans numbered titles", () => {
    expect(cleanTitle("  ፲፪.  ስሙ   ይባረክ ")).toBe("ስሙ ይባረክ");
    expect(cleanTitle("3) Title")).toBe("Title");
  });
});

describe("candidates", () => {
  const ORG = "00000000-0000-4000-8000-000000000001";

  it("parses sections, flags empty and repeated songs, and detects the language", () => {
    const list = toCandidates([
      { source: "a", title: "ሀ", body: "ቁጥር 1\nመስመር\n\nአዝማች\nአዝማች መስመር\n\nአዝማች" },
      { source: "a", title: "ባዶ", body: "" },
      { source: "a", title: "ሀ", body: "ቁጥር 1\nመስመር" },
      { source: "a", title: "English", body: "Plain english words here" },
    ]);
    expect(list[0]!.sections.map((s) => s.type)).toEqual(["verse", "chorus"]);
    expect(list[0]!.order).toEqual([0, 1, 1]);
    expect(list[0]!.firstLine).toBe("መስመር");
    expect(list[1]!.issues).toContain("noLyrics");
    expect(blocking(list[1]!)).toBe(true);
    expect(list[2]!.issues).toContain("repeated");
    expect(list[3]!.language).toBe("en");
    expect(list[0]!.language).toBe("am");
  });

  it("builds a valid song with the singing order, like the editor's paste import", () => {
    const [c] = toCandidates([
      { source: "a", title: "ሀ", body: "ቁጥር 1\nመስመር\n\nአዝማች\nአዝማች መስመር\n\nአዝማች" },
    ]);
    const song = toSongInput(c!, {
      organizationId: ORG,
      artistIds: [],
      albumId: null,
      rightsStatus: "church_use_only",
      sourceNote: "Imported from a.docx",
    });
    const parsed = songSchema.parse(song);
    expect(parsed.sections).toHaveLength(2);
    expect(parsed.arrangement).toEqual([
      parsed.sections[0]!.id,
      parsed.sections[1]!.id,
      parsed.sections[1]!.id,
    ]);
    expect(parsed.rightsStatus).toBe("church_use_only");
  });
});
