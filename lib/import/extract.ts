/**
 * Bulk import, step 1: read a file into plain "blocks" (lines, headings, breaks). Runs in
 * the browser — files never leave the computer. .docx and .pptx are zip archives of XML;
 * only the few XML parts we need are inflated, with size limits (zip bombs).
 */
import { unzipSync } from "fflate";

export type Block =
  /** `heading`: a Word heading/title paragraph or a PowerPoint title placeholder. */
  | { type: "line"; text: string; heading?: boolean }
  | { type: "blank" }
  /** A Word page break. */
  | { type: "page" }
  /** The end of a PowerPoint slide. */
  | { type: "slide" };

export type SourceKind = "txt" | "docx" | "pptx" | "paste";

export interface ImportSource {
  name: string;
  kind: SourceKind;
  blocks: Block[];
  /** Typed with an old non-Unicode Amharic font: letters come out as Latin characters. */
  legacyFont: boolean;
}

export type ExtractError = "oldFormat" | "pdf" | "unsupported" | "tooBig" | "unreadable";

export const MAX_FILE_BYTES = 15 * 1024 * 1024;
/** Total inflated XML read from one archive. */
const MAX_XML_BYTES = 60 * 1024 * 1024;

// Text ----------------------------------------------------------------------------------------

/** Decodes a text file: UTF-8 (with or without BOM) or UTF-16 with a BOM. */
export function decodeText(bytes: Uint8Array): string | null {
  try {
    if (bytes[0] === 0xff && bytes[1] === 0xfe)
      return new TextDecoder("utf-16le").decode(bytes.subarray(2));
    if (bytes[0] === 0xfe && bytes[1] === 0xff)
      return new TextDecoder("utf-16be").decode(bytes.subarray(2));
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    return null;
  }
}

export function textBlocks(text: string): Block[] {
  return text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((raw): Block => {
      const text = raw.replace(/\s+$/u, "");
      return text.trim() ? { type: "line", text } : { type: "blank" };
    });
}

// XML -----------------------------------------------------------------------------------------

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const n =
        code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    }
    return ENTITIES[code] ?? match;
  });
}

interface Token {
  close: boolean;
  selfClose: boolean;
  name: string;
  attrs: string;
  text?: string;
}

/** A tolerant streaming tokenizer: tags and text, enough for Office's flat XML. */
function* tokens(xml: string): Generator<Token> {
  const re = /<(\/?)([\w:.-]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    if (m[5] !== undefined)
      yield { close: false, selfClose: false, name: "#text", attrs: "", text: m[5] };
    else yield { close: m[1] === "/", selfClose: m[4] === "/", name: m[2]!, attrs: m[3] ?? "" };
  }
}

function attr(attrs: string, name: string): string | null {
  const m = new RegExp(`(?:^|\\s)${name.replace(":", "\\:")}\\s*=\\s*("([^"]*)"|'([^']*)')`).exec(
    attrs,
  );
  return m ? decodeEntities(m[2] ?? m[3] ?? "") : null;
}

// Legacy fonts --------------------------------------------------------------------------------

/** Pre-Unicode Ethiopic fonts (Visual Geez, Power Geez, Agafari, Ge'ez-1…). */
const LEGACY_FONT =
  /^(vg2|vg 2|vg2000|visual ?geez(?! ?unicode)|power ?geez(?! ?unicode)|ge'?ez[- ]?\d|geeza|geez ?(main|bold|light|title)|agf\b|agafari|amh(aric)? ?\d)/i;

const ETHIOPIC = /[ሀ-፿ᎀ-᎟ⶀ-⷟꬀-꬯]/gu;
const LATIN = /[a-z]/gi;

export function looksLikeLegacyFont(fonts: Iterable<string>, blocks: Block[]): boolean {
  const legacy = [...fonts].some((f) => LEGACY_FONT.test(f.trim()));
  if (!legacy) return false;
  const text = blocks.map((b) => (b.type === "line" ? b.text : "")).join(" ");
  const ethiopic = text.match(ETHIOPIC)?.length ?? 0;
  const latin = text.match(LATIN)?.length ?? 0;
  return latin > 20 && ethiopic < latin * 0.05;
}

// Word ----------------------------------------------------------------------------------------

const HEADING_STYLE = /^(heading|title|subtitle|berschrift|titre|titulo|título|kop|rubrik)/i;

/** Paragraphs of word/document.xml as blocks. Exported for tests. */
export function docxBlocks(xml: string): { blocks: Block[]; fonts: Set<string> } {
  const blocks: Block[] = [];
  const fonts = new Set<string>();
  /** `broke`: a page break happened inside; empty text after it is not a blank line. */
  type Para = { lines: string[]; heading: boolean; broke: boolean };
  const stack: Para[] = [];
  let inText = false;

  const flush = (p: Para) => {
    const lines = p.lines.map((l) => l.replace(/\s+$/u, ""));
    if (lines.every((l) => !l.trim())) {
      if (!p.broke) blocks.push({ type: "blank" });
      return;
    }
    if (p.heading) {
      blocks.push({
        type: "line",
        text: lines
          .map((l) => l.trim())
          .filter(Boolean)
          .join(" "),
        heading: true,
      });
      return;
    }
    for (const line of lines)
      blocks.push(line.trim() ? { type: "line", text: line } : { type: "blank" });
  };

  for (const t of tokens(xml)) {
    const p = stack[stack.length - 1];
    if (t.name === "#text") {
      if (inText && p) p.lines[p.lines.length - 1] += decodeEntities(t.text!);
      continue;
    }
    switch (t.name) {
      case "w:p":
        if (t.selfClose) blocks.push({ type: "blank" });
        else if (!t.close) stack.push({ lines: [""], heading: false, broke: false });
        else {
          const done = stack.pop();
          if (done) flush(done);
        }
        break;
      case "w:t":
        inText = !t.close && !t.selfClose;
        break;
      case "w:pStyle": {
        const v = attr(t.attrs, "w:val");
        if (p && v && HEADING_STYLE.test(v)) p.heading = true;
        break;
      }
      case "w:outlineLvl": {
        const v = Number(attr(t.attrs, "w:val"));
        if (p && Number.isInteger(v) && v >= 0 && v <= 2) p.heading = true;
        break;
      }
      case "w:tab":
        if (p && !t.close) p.lines[p.lines.length - 1] += " ";
        break;
      case "w:cr":
        if (p && !t.close) p.lines.push("");
        break;
      case "w:br":
        if (!p || t.close) break;
        if (attr(t.attrs, "w:type") === "page") {
          // Close what came before the break, mark the page, and continue the paragraph.
          flush({ lines: p.lines, heading: p.heading, broke: true });
          blocks.push({ type: "page" });
          p.lines = [""];
          p.broke = true;
        } else p.lines.push("");
        break;
      case "w:rFonts":
        for (const a of ["w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"]) {
          const f = attr(t.attrs, a);
          if (f) fonts.add(f);
        }
        break;
      case "w:font": {
        const f = attr(t.attrs, "w:name");
        if (f && !t.close) fonts.add(f);
        break;
      }
    }
  }
  return { blocks, fonts };
}

// PowerPoint ----------------------------------------------------------------------------------

/** Text of one slide: its title placeholder and the other text, as blocks. Exported for tests. */
export function slideBlocks(xml: string): { blocks: Block[]; fonts: Set<string> } {
  const fonts = new Set<string>();
  type Shape = { kind: "title" | "body" | "skip"; paras: string[] };
  const shapes: Shape[] = [];
  let shape: Shape | null = null;
  const loose: Shape = { kind: "body", paras: [] }; // tables and other frames
  let para: string | null = null;
  let inText = false;

  for (const t of tokens(xml)) {
    if (t.name === "#text") {
      if (inText && para !== null) para += decodeEntities(t.text!);
      continue;
    }
    switch (t.name) {
      case "p:sp":
        if (t.close) {
          if (shape) shapes.push(shape);
          shape = null;
        } else if (!t.selfClose) shape = { kind: "body", paras: [] };
        break;
      case "p:ph": {
        const type = attr(t.attrs, "type");
        if (shape && (type === "title" || type === "ctrTitle")) shape.kind = "title";
        else if (shape && (type === "sldNum" || type === "ftr" || type === "dt"))
          shape.kind = "skip";
        break;
      }
      case "a:p":
        if (t.selfClose) (shape ?? loose).paras.push("");
        else if (!t.close) para = "";
        else {
          (shape ?? loose).paras.push(para ?? "");
          para = null;
        }
        break;
      case "a:t":
        inText = !t.close && !t.selfClose;
        break;
      case "a:br":
        if (para !== null) para += "\n";
        break;
      case "a:latin":
      case "a:ea":
      case "a:cs":
      case "a:sym": {
        const f = attr(t.attrs, "typeface");
        if (f && !f.startsWith("+")) fonts.add(f);
        break;
      }
    }
  }
  if (loose.paras.length) shapes.push(loose);

  const blocks: Block[] = [];
  const title = shapes
    .filter((s) => s.kind === "title")
    .flatMap((s) => s.paras)
    .join(" ")
    .replace(/\s+/gu, " ")
    .trim();
  if (title) blocks.push({ type: "line", text: title, heading: true });
  for (const s of shapes) {
    if (s.kind !== "body") continue;
    for (const p of s.paras)
      for (const line of p.split("\n")) {
        const text = line.replace(/\s+$/u, "");
        blocks.push(text.trim() ? { type: "line", text } : { type: "blank" });
      }
  }
  blocks.push({ type: "slide" });
  return { blocks, fonts };
}

/** Slide part names in presentation order (falls back to slide number order). */
export function slideOrder(
  presentationXml: string | undefined,
  relsXml: string | undefined,
  available: string[],
): string[] {
  const byNumber = [...available].sort(
    (a, b) => Number(/(\d+)\.xml$/.exec(a)?.[1]) - Number(/(\d+)\.xml$/.exec(b)?.[1]),
  );
  if (!presentationXml || !relsXml) return byNumber;
  const targets = new Map<string, string>();
  for (const m of relsXml.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = attr(m[1]!, "Id");
    const target = attr(m[1]!, "Target");
    if (id && target) targets.set(id, target);
  }
  const ordered: string[] = [];
  for (const m of presentationXml.matchAll(/<p:sldId\b([^>]*)\/?>/g)) {
    const target = targets.get(attr(m[1]!, "r:id") ?? "");
    if (!target) continue;
    const path = target.startsWith("/") ? target.slice(1) : `ppt/${target.replace(/^\.\//, "")}`;
    if (available.includes(path)) ordered.push(path);
  }
  return ordered.length ? ordered : byNumber;
}

// Archives ------------------------------------------------------------------------------------

function unzipParts(bytes: Uint8Array, wanted: (name: string) => boolean): Record<string, string> {
  let total = 0;
  const files = unzipSync(bytes, {
    filter: (file) => {
      if (!wanted(file.name)) return false;
      total += file.originalSize;
      return file.originalSize < MAX_XML_BYTES && total < MAX_XML_BYTES;
    },
  });
  const decoder = new TextDecoder("utf-8");
  return Object.fromEntries(
    Object.entries(files).map(([name, data]) => [name, decoder.decode(data)]),
  );
}

const SLIDE = /^ppt\/slides\/slide\d+\.xml$/;

export function extractDocx(bytes: Uint8Array, name: string): ImportSource {
  const parts = unzipParts(bytes, (n) => n === "word/document.xml" || n === "word/fontTable.xml");
  const doc = parts["word/document.xml"];
  if (!doc) throw new Error("unreadable");
  const { blocks, fonts } = docxBlocks(doc);
  for (const m of (parts["word/fontTable.xml"] ?? "").matchAll(/<w:font\b([^>]*)>/g)) {
    const f = attr(m[1]!, "w:name");
    if (f) fonts.add(f);
  }
  return { name, kind: "docx", blocks, legacyFont: looksLikeLegacyFont(fonts, blocks) };
}

export function extractPptx(bytes: Uint8Array, name: string): ImportSource {
  const parts = unzipParts(
    bytes,
    (n) => SLIDE.test(n) || n === "ppt/presentation.xml" || n === "ppt/_rels/presentation.xml.rels",
  );
  const slides = slideOrder(
    parts["ppt/presentation.xml"],
    parts["ppt/_rels/presentation.xml.rels"],
    Object.keys(parts).filter((n) => SLIDE.test(n)),
  );
  if (!slides.length) throw new Error("unreadable");
  const blocks: Block[] = [];
  const fonts = new Set<string>();
  for (const path of slides) {
    const slide = slideBlocks(parts[path]!);
    blocks.push(...slide.blocks);
    slide.fonts.forEach((f) => fonts.add(f));
  }
  return { name, kind: "pptx", blocks, legacyFont: looksLikeLegacyFont(fonts, blocks) };
}

const OLE = [0xd0, 0xcf, 0x11, 0xe0];
const ZIP = [0x50, 0x4b];
const PDF = [0x25, 0x50, 0x44, 0x46];
const starts = (bytes: Uint8Array, sig: number[]) => sig.every((b, i) => bytes[i] === b);

/** Reads one file. Checks the bytes, not just the file name. */
export function extractFile(
  name: string,
  bytes: Uint8Array,
): { ok: true; source: ImportSource } | { ok: false; error: ExtractError } {
  if (bytes.length > MAX_FILE_BYTES) return { ok: false, error: "tooBig" };
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";
  if (starts(bytes, PDF)) return { ok: false, error: "pdf" };
  if (starts(bytes, OLE)) return { ok: false, error: "oldFormat" };
  try {
    if (starts(bytes, ZIP) && ext === "docx") return { ok: true, source: extractDocx(bytes, name) };
    if (starts(bytes, ZIP) && ext === "pptx") return { ok: true, source: extractPptx(bytes, name) };
    if (ext === "txt" || ext === "text" || ext === "md") {
      const text = decodeText(bytes);
      if (text === null) return { ok: false, error: "unreadable" };
      return {
        ok: true,
        source: { name, kind: "txt", blocks: textBlocks(text), legacyFont: false },
      };
    }
  } catch {
    return { ok: false, error: "unreadable" };
  }
  return { ok: false, error: ext === "doc" || ext === "ppt" ? "oldFormat" : "unsupported" };
}
