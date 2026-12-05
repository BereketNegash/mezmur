"use client";

import { useLayoutEffect, useRef } from "react";

import { largestFittingSize } from "@/lib/presentation/autofit";
import type { SlideContent, SlideVerses, Theme } from "@/lib/presentation/schema";
import { fontSizeRange } from "@/lib/presentation/themes";
import { VERSE_LAYOUT, verseFrame } from "@/lib/verses/layout";

import { FONT_STACKS, hexToRgba } from "./fitted-text";

/**
 * A sermon-verse slide on the stage: the reference on top, then the verses with small
 * raised verse numbers, always left-aligned with equal space on the left and the right.
 * The theme gives the font, weight, colour, shadow, text box and vertical position.
 *
 * The text is drawn at one comfortable size on every slide (so slides look alike), and is
 * made smaller only when a slide holds more than fits.
 */
export function FittedVerses({
  slide,
  verses,
  theme,
  padding,
  bottomReserve,
  testId,
}: {
  slide: SlideContent;
  verses: SlideVerses;
  theme: Theme;
  /** Space the stage already keeps clear on every side (the theme's safe area). */
  padding: number;
  /** Extra space the stage keeps clear at the bottom (the footer). */
  bottomReserve: number;
  testId?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const t = theme.typography;
  const frame = verseFrame(theme.aspect, {
    safeArea: theme.safeArea,
    footerReserve: bottomReserve,
  });
  const comfortable = Math.round(frame.font);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const text = textRef.current;
    if (!box || !text) return;

    const fit = () => {
      const fits = (size: number) => {
        text.style.fontSize = `${size}px`;
        return (
          text.scrollHeight <= box.clientHeight + 0.5 && text.scrollWidth <= box.clientWidth + 0.5
        );
      };
      const min = Math.min(fontSizeRange(theme).min, comfortable);
      const size = largestFittingSize(min, comfortable, fits);
      text.style.fontSize = `${size}px`;
      text.dataset.fontSize = String(size);
    };

    fit();
    // Re-fit once web fonts arrive (metrics change).
    let cancelled = false;
    document.fonts?.ready.then(() => !cancelled && fit());
    return () => {
      cancelled = true;
    };
  }, [slide, verses, theme, comfortable, padding, bottomReserve]);

  const justify =
    t.verticalPosition === "top"
      ? "flex-start"
      : t.verticalPosition === "bottom"
        ? "flex-end"
        : "center";
  const boxed = Boolean(t.boxColor && t.boxOpacity > 0);

  return (
    <div
      ref={boxRef}
      className="absolute flex flex-col"
      style={{
        // The stage keeps `padding` clear already; add the rest of the verse margins.
        top: Math.max(0, frame.padTop - padding),
        bottom: Math.max(0, frame.padBottom - padding - bottomReserve),
        left: Math.max(0, frame.padX - padding),
        right: Math.max(0, frame.padX - padding),
        justifyContent: justify,
      }}
    >
      <div
        ref={textRef}
        lang={slide.lang}
        data-testid={testId}
        data-verses="true"
        data-comfortable-size={comfortable}
        className="mezmur-verses"
        style={{
          fontSize: comfortable,
          fontFamily: FONT_STACKS[t.fontFamily],
          fontWeight: t.fontWeight,
          color: t.color,
          textAlign: "left",
          lineHeight: VERSE_LAYOUT.lineHeight,
          letterSpacing: `${t.letterSpacing}em`,
          textShadow: t.shadow
            ? "0 0.04em 0.14em rgba(0,0,0,0.85), 0 0 0.4em rgba(0,0,0,0.35)"
            : undefined,
          backgroundColor: boxed ? hexToRgba(t.boxColor!, t.boxOpacity) : undefined,
          padding: boxed ? "0.3em 0.5em" : undefined,
          borderRadius: boxed ? "0.2em" : undefined,
        }}
      >
        {verses.reference ? (
          <div
            data-verse-reference=""
            className="flex items-center"
            style={{
              fontSize: `${VERSE_LAYOUT.referenceSize}em`,
              gap: "0.6em",
              marginBottom: `${(VERSE_LAYOUT.header - VERSE_LAYOUT.referenceSize * VERSE_LAYOUT.lineHeight) / VERSE_LAYOUT.referenceSize}em`,
            }}
          >
            <span className="min-w-0 shrink" style={{ opacity: 0.85, letterSpacing: "0.02em" }}>
              {verses.reference}
            </span>
            <span
              aria-hidden
              className="min-w-8 flex-1"
              style={{ height: "0.08em", backgroundColor: "currentColor", opacity: 0.3 }}
            />
          </div>
        ) : null}
        {verses.items.map((item, i) => (
          <p
            key={i}
            data-verse=""
            style={{ marginTop: i > 0 ? `${VERSE_LAYOUT.verseGap}em` : undefined }}
          >
            {item.number !== null ? (
              <span
                data-verse-number=""
                style={{
                  position: "relative",
                  top: "-0.8em",
                  fontSize: `${VERSE_LAYOUT.numberSize}em`,
                  fontWeight: Math.max(t.fontWeight, 700),
                  opacity: 0.75,
                  marginInlineEnd: `${VERSE_LAYOUT.numberGap / VERSE_LAYOUT.numberSize}em`,
                }}
              >
                {item.number}
              </span>
            ) : null}
            {item.text}
          </p>
        ))}
      </div>
    </div>
  );
}
