"use client";

import { useTranslations } from "next-intl";

import type { Cursor, PresenterItem } from "@/lib/presentation/presenter";
import { sectionShortCode } from "@/lib/songs/sections";
import { cn } from "@/lib/utils";

/** Slides of the selected item. Click a slide to show it live. */
export function SlideGrid({
  item,
  itemIndex,
  live,
  preview,
  onGoLive,
}: {
  item: PresenterItem | undefined;
  itemIndex: number;
  live: Cursor | null;
  preview: Cursor | null;
  onGoLive: (cursor: Cursor) => void;
}) {
  const t = useTranslations("studio");
  if (!item) return <p className="p-6 text-sm text-text-muted">{t("selectItem")}</p>;
  if (item.slides.length === 0)
    return <p className="p-6 text-sm text-text-muted">{t("noSlides")}</p>;

  return (
    <ol
      className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-2 p-3"
      aria-label={t("slides")}
      data-testid="slide-grid"
    >
      {item.slides.map((slide, index) => {
        const isLive = live?.item === itemIndex && live.slide === index;
        const isPreview = !isLive && preview?.item === itemIndex && preview.slide === index;
        return (
          <li key={slide.id}>
            <button
              type="button"
              onClick={() => onGoLive({ item: itemIndex, slide: index })}
              aria-label={t("goLive", { n: index + 1 })}
              aria-current={isLive ? "true" : undefined}
              data-testid="slide-thumb"
              data-live={isLive ? "true" : undefined}
              className={cn(
                "relative flex h-full min-h-24 w-full flex-col gap-1 rounded-md border border-border bg-[#0d1426] p-2 pt-6 text-left text-white transition-colors hover:border-border-strong focus-visible:outline-2 focus-visible:outline-ring",
                isLive && "border-danger ring-2 ring-danger/60",
                isPreview && "border-dashed border-accent",
              )}
            >
              <span className="absolute top-1.5 right-14 left-2 flex min-w-0 items-center gap-1.5 text-[10px] font-semibold text-white/60">
                <span className="rounded-sm bg-white/10 px-1 tabular-nums">{index + 1}</span>
                {slide.verses ? (
                  <span className="truncate" lang={slide.lang} data-testid="slide-thumb-reference">
                    {slide.verses.reference}
                  </span>
                ) : (
                  <>
                    {sectionShortCode({ type: slide.sectionType, number: slide.sectionNumber })}
                    {slide.partCount > 1 ? ` · ${slide.part + 1}/${slide.partCount}` : ""}
                  </>
                )}
              </span>
              {isLive ? (
                <span className="absolute top-1.5 right-2 rounded-sm bg-danger-solid px-1 text-[10px] font-bold text-white">
                  {t("live")}
                </span>
              ) : null}
              <span
                lang={slide.lang ?? item.lang}
                className="line-clamp-4 text-xs leading-relaxed whitespace-pre-line"
              >
                {slide.verses
                  ? slide.verses.items.map((v, i) => (
                      <span key={i} className="block">
                        {v.number !== null ? (
                          <sup className="mr-0.5 text-[9px] font-bold text-white/60">
                            {v.number}
                          </sup>
                        ) : null}
                        {v.text}
                      </span>
                    ))
                  : slide.lines.join("\n")}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
