import { stageSize } from "@/lib/presentation/aspect";
import type { Aspect } from "@/lib/presentation/schema";
import { cn } from "@/lib/utils";
import { VERSE_LAYOUT } from "@/lib/verses/layout";
import type { VerseSlide } from "@/lib/verses/slides";

/**
 * One verse slide, drawn to scale inside its frame: the reference on top, then the verses
 * with small verse numbers, left-aligned with equal space on both sides. Sizes are in
 * container units, so it looks the same in a small preview and on a projector. The frame
 * (any element with `container-type: inline-size` and the slide's aspect ratio) provides
 * the size.
 */
export function VerseSlideView({
  slide,
  aspect,
  className,
}: {
  slide: VerseSlide;
  aspect: Aspect;
  className?: string;
}) {
  const { width, height } = stageSize(aspect);
  // 1cqw = 1% of the slide width; the layout constants are shares of the stage.
  const font = (VERSE_LAYOUT.fontSize * Math.min(width, height) * 100) / width;
  const padY = (VERSE_LAYOUT.marginY * height * 100) / width;
  const padX = VERSE_LAYOUT.marginX * 100;
  const refSize = VERSE_LAYOUT.referenceSize;

  return (
    <div
      className={cn("absolute inset-0 flex flex-col justify-center text-start", className)}
      style={{
        fontSize: `${font}cqw`,
        lineHeight: VERSE_LAYOUT.lineHeight,
        padding: `${padY}cqw ${padX}cqw`,
      }}
      data-testid="verse-slide-content"
    >
      {slide.reference ? (
        <p
          className="font-semibold opacity-80"
          style={{
            fontSize: `${refSize}em`,
            marginBottom: `${(VERSE_LAYOUT.header - refSize * VERSE_LAYOUT.lineHeight) / refSize}em`,
          }}
          data-testid="verse-slide-reference"
        >
          {slide.reference}
        </p>
      ) : null}
      {slide.pieces.map((piece, i) => (
        <p
          key={`${piece.verseId}:${piece.part}`}
          lang="am"
          className="font-semibold"
          style={{ marginTop: i > 0 ? `${VERSE_LAYOUT.verseGap}em` : undefined }}
        >
          {piece.number !== null ? (
            <span
              className="relative font-bold opacity-75"
              style={{
                fontSize: `${VERSE_LAYOUT.numberSize}em`,
                top: "-0.8em",
                marginInlineEnd: `${VERSE_LAYOUT.numberGap / VERSE_LAYOUT.numberSize}em`,
              }}
            >
              {piece.number}
            </span>
          ) : null}
          {piece.text}
        </p>
      ))}
    </div>
  );
}
