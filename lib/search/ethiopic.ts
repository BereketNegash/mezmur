/**
 * Ethiopic-aware search keys (Spec §8).
 *
 * Lyrics and titles are stored exactly as typed. For search we build a separate key that
 * folds spelling variants which sound the same, so a search for "ጸጋ" also finds "ፀጋ".
 *
 * Mirrored by `public.search_key(text)` in supabase/migrations/*_songs.sql. The two must
 * produce identical output: tests/integration/search-key-parity.test.ts checks this.
 *
 * Steps:
 *  1. Unicode NFKD, then drop combining marks (Latin accents U+0300–U+036F and the Ethiopic
 *     combining marks U+135D–U+135F), so "Café" → "Cafe".
 *  2. Lower-case ASCII letters.
 *  3. Fold Ethiopic homophones (see FAMILY_FOLDS / ORDER_FOLDS).
 *  4. Replace everything that isn't an ASCII letter/digit or an Ethiopic letter/number with
 *     a space. This removes Ethiopic punctuation (። ፣ ፤ ፥ ፦ ፧ ፡ ፠ ፨) and Latin punctuation.
 *  5. Collapse whitespace and trim.
 */

/**
 * Consonant families that are pronounced identically in modern Amharic. Each entry maps
 * `count` consecutive code points (the 1st–7th orders, plus the 8th where both families
 * share its meaning) of one family onto another.
 */
export const FAMILY_FOLDS: readonly { from: number; to: number; count: number; note: string }[] = [
  { from: 0x1210, to: 0x1200, count: 7, note: "ሐ → ሀ" },
  { from: 0x1280, to: 0x1200, count: 7, note: "ኀ → ሀ" },
  { from: 0x1220, to: 0x1230, count: 8, note: "ሠ → ሰ (incl. ሧ → ሷ)" },
  { from: 0x12d0, to: 0x12a0, count: 7, note: "ዐ → አ" },
  { from: 0x1340, to: 0x1338, count: 7, note: "ፀ → ጸ" },
];

/**
 * Within the (folded) ሀ and አ families the 1st and 4th orders sound alike in Amharic and
 * are written both ways (ሀገር / ሃገር, አዲስ / ኣዲስ). Applied after FAMILY_FOLDS.
 */
export const ORDER_FOLDS: readonly { from: number; to: number; note: string }[] = [
  { from: 0x1203, to: 0x1200, note: "ሃ → ሀ" },
  { from: 0x12a3, to: 0x12a0, note: "ኣ → አ" },
];

/** The complete single-character fold table (source code point → folded code point). */
export const FOLD_TABLE: ReadonlyMap<number, number> = (() => {
  const orderFold = new Map(ORDER_FOLDS.map((f) => [f.from, f.to]));
  const table = new Map<number, number>();
  for (const { from, to, count } of FAMILY_FOLDS) {
    for (let i = 0; i < count; i += 1) {
      const target = to + i;
      table.set(from + i, orderFold.get(target) ?? target);
    }
  }
  for (const [from, to] of orderFold) table.set(from, to);
  return table;
})();

const COMBINING_MARKS = /[̀-ͯ፝-፟]/g;
const ASCII_UPPER = /[A-Z]/g;
// Keep: ASCII letters/digits, Ethiopic syllables (U+1200–U+135A), Ethiopic numbers
// (U+1369–U+137C), Ethiopic Supplement, Extended and Extended-A.
const NOT_SEARCHABLE = /[^a-z0-9ሀ-ፚ፩-፼ᎀ-᎙ⶀ-ⷞ꬀-꬯]+/g;

function foldCharacters(text: string): string {
  let out = "";
  for (const char of text) {
    const cp = char.codePointAt(0)!;
    const folded = FOLD_TABLE.get(cp);
    out += folded === undefined ? char : String.fromCodePoint(folded);
  }
  return out;
}

/** Builds the search key for a piece of text. Never use it to change stored text. */
export function searchKey(input: string | null | undefined): string {
  if (!input) return "";
  const stripped = input.normalize("NFKD").replace(COMBINING_MARKS, "");
  const lowered = stripped.replace(ASCII_UPPER, (c) => c.toLowerCase());
  return foldCharacters(lowered).replace(NOT_SEARCHABLE, " ").trim();
}

/** Search tokens for a query (unique, in order). */
export function searchTokens(query: string): string[] {
  const key = searchKey(query);
  return key ? [...new Set(key.split(" "))] : [];
}

/** True when every token of `query` occurs somewhere in `text` (both compared as keys). */
export function matchesQuery(text: string, query: string): boolean {
  const haystack = searchKey(text);
  return searchTokens(query).every((token) => haystack.includes(token));
}
