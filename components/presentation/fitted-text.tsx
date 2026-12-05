"use client";

import { useLayoutEffect, useRef } from "react";

import { largestFittingSize } from "@/lib/presentation/autofit";
import type { SlideContent, Theme } from "@/lib/presentation/schema";
import { fontSizeRange } from "@/lib/presentation/themes";

export const FONT_STACKS = {
  sans: "var(--font-noto-sans-ethiopic), var(--font-inter), 'Noto Sans Ethiopic', 'Nyala', sans-serif",
  serif: "var(--font-noto-serif-ethiopic), Georgia, 'Noto Serif Ethiopic', serif",
} as const;

/**
 * Slide text that always fits its box: the largest font size (or the manual size, if
 * smaller) at which nothing overflows horizontally or vertically. Lines are kept as
 * typed; a line wider than the box wraps at spaces.
 */
export function FittedText({
  slide,
  theme,
  testId,
}: {
  slide: SlideContent;
  theme: Theme;
  testId?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const t = theme.typography;

  useLayoutEffect(() => {
    const box = boxRef.current;
    const text = textRef.current;
    if (!box || !text) return;

    const fit = () => {
      const { min, max } = fontSizeRange(theme);
      const upper = t.fontSize === "auto" ? max : Math.min(t.fontSize, max * 2);
      const fits = (size: number) => {
        text.style.fontSize = `${size}px`;
        return (
          text.scrollHeight <= box.clientHeight + 0.5 && text.scrollWidth <= box.clientWidth + 0.5
        );
      };
      // Prefer keeping every lyric line on one row; wrap only when even the smallest
      // size can't fit the longest line.
      text.style.whiteSpace = "nowrap";
      let size = largestFittingSize(min, upper, fits);
      if (!fits(size)) {
        text.style.whiteSpace = "normal";
        size = largestFittingSize(min, upper, fits);
      }
      text.style.fontSize = `${size}px`;
      text.dataset.fontSize = String(size);
      text.dataset.wrap = text.style.whiteSpace === "normal" ? "true" : "false";
    };

    fit();
    // Re-fit once web fonts arrive (metrics change).
    let cancelled = false;
    document.fonts?.ready.then(() => !cancelled && fit());
    return () => {
      cancelled = true;
    };
  }, [slide, theme, t.fontSize]);

  const justify =
    t.verticalPosition === "top"
      ? "flex-start"
      : t.verticalPosition === "bottom"
        ? "flex-end"
        : "center";

  return (
    <div
      className="absolute inset-0 flex flex-col"
      style={{ justifyContent: justify, alignItems: "center" }}
    >
      <div
        ref={boxRef}
        className="relative flex h-full flex-col"
        style={{ width: `${t.maxWidth}%`, justifyContent: justify }}
      >
        <div
          ref={textRef}
          lang={slide.lang}
          data-testid={testId}
          className="mezmur-lyrics"
          style={{
            fontFamily: FONT_STACKS[t.fontFamily],
            fontWeight: t.fontWeight,
            color: t.color,
            textAlign: t.align,
            lineHeight: t.lineHeight,
            letterSpacing: `${t.letterSpacing}em`,
            textShadow: t.shadow
              ? "0 0.04em 0.14em rgba(0,0,0,0.85), 0 0 0.4em rgba(0,0,0,0.35)"
              : undefined,
            backgroundColor: t.boxColor ? hexToRgba(t.boxColor, t.boxOpacity) : undefined,
            padding: t.boxColor && t.boxOpacity > 0 ? "0.25em 0.6em" : undefined,
            borderRadius: t.boxColor && t.boxOpacity > 0 ? "0.2em" : undefined,
          }}
        >
          {slide.lines.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
          {slide.secondary ? (
            <div
              lang="en"
              style={{ fontSize: "0.5em", opacity: 0.85, marginTop: "0.5em", lineHeight: 1.35 }}
            >
              {slide.secondary}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function hexToRgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
