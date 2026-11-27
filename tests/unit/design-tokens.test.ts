import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

/** Guards WCAG AA contrast (4.5:1) for the text/background token pairs (Spec §7). */
const css = readFileSync(resolve(process.cwd(), "app/globals.css"), "utf8");

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6});/g)].map((m) => [m[1]!, m[2]!]),
  );
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = [
  "text-primary",
  "text-secondary",
  "text-muted",
  "accent-text",
  "danger",
  "success",
  "warning",
  "gold",
];
const BACKGROUNDS = ["surface", "surface-elevated", "surface-overlay"];

describe.each([
  ["dark", ':root,\n[data-theme="dark"]'],
  ["light", '[data-theme="light"] {'],
])("%s theme contrast", (_name, selector) => {
  const t = tokens(selector);

  it.each(TEXT.flatMap((fg) => BACKGROUNDS.map((bg) => [fg, bg] as const)))(
    "%s on %s ≥ 4.5:1",
    (fg, bg) => {
      expect(contrast(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it("button text on the accent and danger fills ≥ 4.5:1", () => {
    expect(contrast(t["accent-foreground"]!, t.accent!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#ffffff", t["danger-solid"]!)).toBeGreaterThanOrEqual(4.5);
  });
});
