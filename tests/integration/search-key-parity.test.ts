/**
 * The database (public.search_key) and the app (lib/search/ethiopic.ts) must build the same
 * search key, or search results would depend on where the key was computed (Spec §8).
 */
import { describe, expect, it } from "vitest";

import { searchKey } from "@/lib/search/ethiopic";

import { anonClient } from "./helpers";

async function sqlKey(input: string): Promise<string> {
  const { data, error } = await anonClient().rpc("search_key", { input });
  if (error) throw error;
  return data as string;
}

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i));

describe("search key parity (SQL ↔ TypeScript)", () => {
  it("agrees on every Ethiopic code point, one at a time", async () => {
    const chars = [...range(0x1200, 0x139f), ...range(0x2d80, 0x2ddf), ...range(0xab00, 0xab2f)];
    const input = chars.join(" ");
    expect(await sqlKey(input)).toBe(searchKey(input));
  });

  it("agrees on Latin, punctuation and whitespace", async () => {
    const input = [
      ...range(0x20, 0x7e),
      ...range(0xa0, 0x17f),
      "\t",
      "\n",
      "\r\n",
      "—",
      "’",
      "​",
      "﻿",
    ].join(" ");
    expect(await sqlKey(input)).toBe(searchKey(input));
  });

  it.each([
    "ፀጋው ሓያል ነው፣ ሠላም ለዓለም። Café YESUS",
    "እግዚአብሔር ይመስገን፤ ሃሌ ሉያ!",
    "  ኃይልና   ብርታት\n\nዓለም ሁሉ ይስማ፦ ",
    "Demo Song 1 / ማሳያ መዝሙር ፩ (2024)",
    "Café Noël — naïve façade",
    "ቍ ኵ ጐ ፝ ፞ ፟ ፠ ፡ ። ፣ ፤ ፥ ፦ ፧ ፨",
    "",
  ])("agrees on %j", async (input) => {
    expect(await sqlKey(input)).toBe(searchKey(input));
  });
});
