"use client";

import { AlertTriangleIcon, ArrowLeftIcon, ArrowRightIcon, RotateCcwIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { Stage } from "@/components/presentation/stage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert } from "@/components/ui/states";
import { aspectId } from "@/lib/presentation/aspect";
import type { LookOption } from "@/lib/presentation/looks";
import type { Aspect, DisplayState, Theme } from "@/lib/presentation/schema";
import { cn } from "@/lib/utils";
import { verseSlideContent } from "@/lib/verses/present";
import type { VerseItem } from "@/lib/verses/schema";
import {
  canMoveVerse,
  hasManualLayout,
  type MoveDirection,
  type SlideMode,
  type VerseSlide,
} from "@/lib/verses/slides";

/** Screen shapes offered for the preview (the service uses the projector's own shape). */
export const PREVIEW_ASPECTS: Aspect[] = [
  { w: 16, h: 9 },
  { w: 16, h: 10 },
  { w: 4, h: 3 },
];

/**
 * The "Slides" tab: how the verses fall onto slides, the layout settings, and moving a
 * verse to the previous or next slide.
 */
export function VerseSlidesPanel({
  listId,
  verses,
  slides,
  mode,
  versesPerSlide,
  aspect,
  aspects,
  looks,
  lookId,
  theme,
  logoText,
  canEdit,
  onModeChange,
  onVersesPerSlideChange,
  onAspectChange,
  onLookChange,
  onMove,
  onReset,
}: {
  listId: string;
  verses: VerseItem[];
  slides: VerseSlide[];
  mode: SlideMode;
  versesPerSlide: number;
  aspect: Aspect;
  aspects: Aspect[];
  looks: LookOption[];
  lookId: string;
  /** The previewed look, fitted to the preview's screen shape. */
  theme: Theme;
  /** The church name for the footer, when the look shows one. */
  logoText: string;
  canEdit: boolean;
  onModeChange: (mode: SlideMode) => void;
  onVersesPerSlideChange: (count: number) => void;
  onAspectChange: (aspect: Aspect) => void;
  onLookChange: (id: string) => void;
  onMove: (verseId: string, direction: MoveDirection) => void;
  onReset: () => void;
}) {
  const t = useTranslations("verses.slides");
  const locale = useLocale();
  const lookName = (o: LookOption) =>
    o.kind === "studio"
      ? t("lookStudio")
      : o.churchDefault
        ? t("churchDefault", { name: o.name })
        : locale === "am"
          ? o.name
          : o.nameEn;
  const church = looks.filter((o) => o.kind === "church");
  const builtIn = looks.filter((o) => o.kind === "builtin");
  const byId = new Map(verses.map((v) => [v.id, v]));
  const name = (verseId: string) => {
    const v = byId.get(verseId);
    return v?.reference || (v?.verseNumber != null ? String(v.verseNumber) : "");
  };
  const overfull = slides.filter((s) => s.overfull).length;

  return (
    <div className="grid gap-5" data-testid="verse-slides">
      <section className="grid gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6">
        <fieldset className="grid gap-2" disabled={!canEdit}>
          <legend className="mb-2 text-sm font-medium">{t("layout")}</legend>
          <Segmented
            name="slide-mode"
            value={mode}
            options={[
              { value: "auto", label: t("auto") },
              { value: "fixed", label: t("fixed") },
            ]}
            onChange={(v) => onModeChange(v as SlideMode)}
            testId="verse-slide-mode"
          />
          {mode === "fixed" ? (
            <div className="mt-2 grid gap-2">
              <span id="verses-per-slide-label" className="text-sm font-medium">
                {t("perSlide")}
              </span>
              <Segmented
                name="verses-per-slide"
                labelledBy="verses-per-slide-label"
                value={String(versesPerSlide)}
                options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) }))}
                onChange={(v) => onVersesPerSlideChange(Number(v))}
                testId="verse-per-slide"
              />
            </div>
          ) : null}
          <p className="text-sm text-text-secondary">
            {mode === "auto" ? t("autoHelp") : t("fixedHelp", { count: versesPerSlide })}
          </p>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-[minmax(0,18rem)_auto] sm:items-start">
          <div className="grid gap-2">
            <span id="preview-look-label" className="text-sm font-medium">
              {t("look")}
            </span>
            <Select value={lookId} onValueChange={onLookChange}>
              <SelectTrigger aria-labelledby="preview-look-label" data-testid="verse-preview-look">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {looks
                  .filter((o) => o.kind === "studio")
                  .map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {lookName(o)}
                    </SelectItem>
                  ))}
                {church.length > 0 ? (
                  <SelectGroup>
                    <SelectLabel>{t("churchThemes")}</SelectLabel>
                    {church.map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {lookName(o)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ) : null}
                <SelectGroup>
                  <SelectLabel>{t("builtInThemes")}</SelectLabel>
                  {builtIn.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {lookName(o)}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <span id="preview-shape-label" className="text-sm font-medium">
              {t("screen")}
            </span>
            <Segmented
              name="preview-shape"
              labelledBy="preview-shape-label"
              value={aspectId(aspect)}
              options={aspects.map((a) => ({ value: aspectId(a), label: aspectId(a) }))}
              onChange={(v) => onAspectChange(aspects.find((a) => aspectId(a) === v)!)}
              testId="verse-preview-shape"
            />
          </div>
          <p className="text-sm text-text-secondary sm:col-span-2">{t("lookHelp")}</p>
        </div>
      </section>

      {slides.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border-strong p-6 text-center text-sm text-text-secondary">
          {t("empty")}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <h2 className="text-lg font-semibold" data-testid="verse-slide-count">
              {t("count", { count: slides.length })}
            </h2>
            {canEdit && slides.length > 1 ? (
              <p className="text-sm text-text-secondary">{t("moveHint")}</p>
            ) : null}
          </div>
          {canEdit && hasManualLayout(verses) ? (
            <Alert variant="info">
              <div className="flex flex-wrap items-center gap-3">
                <span>{t("manual")}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={onReset}
                  data-testid="verse-slides-reset"
                >
                  <RotateCcwIcon aria-hidden />
                  {t("reset")}
                </Button>
              </div>
            </Alert>
          ) : null}
          {overfull > 0 ? (
            <Alert variant="warning">{t("overfullHelp", { count: overfull })}</Alert>
          ) : null}

          <ol className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3" data-testid="verse-slide-grid">
            {slides.map((slide, index) => {
              const first = slide.pieces[0]!;
              const last = slide.pieces[slide.pieces.length - 1]!;
              const toPrevious = canEdit && canMoveVerse(slides, first.verseId, "previous");
              const toNext = canEdit && canMoveVerse(slides, last.verseId, "next");
              return (
                <li
                  key={slide.id}
                  className="grid content-start gap-2"
                  data-testid="verse-slide"
                  data-overfull={slide.overfull ? "true" : "false"}
                >
                  <div className="flex min-h-6 items-center gap-2 text-sm">
                    <span className="font-medium text-text-secondary">
                      {t("slide", { number: index + 1 })}
                    </span>
                    {first.parts > 1 ? (
                      <Badge>{t("part", { part: first.part + 1, parts: first.parts })}</Badge>
                    ) : null}
                    {slide.overfull ? (
                      <Badge variant="warning" className="gap-1">
                        <AlertTriangleIcon aria-hidden className="size-3" />
                        {t("overfull")}
                      </Badge>
                    ) : null}
                  </div>
                  <div
                    className={cn(
                      "relative overflow-hidden rounded-md bg-black shadow-sm ring-1 ring-border",
                      slide.overfull && "ring-2 ring-warning",
                    )}
                    style={{ aspectRatio: `${aspect.w} / ${aspect.h}` }}
                    data-testid="verse-slide-frame"
                  >
                    <PreviewStage
                      state={{
                        slide: verseSlideContent(slide, `${listId}:${slide.id}`),
                        black: false,
                        clear: false,
                        logo: false,
                        logoText,
                        logoUrl: null,
                        theme,
                      }}
                    />
                  </div>
                  {toPrevious || toNext ? (
                    <div className="flex items-center gap-2">
                      {toPrevious ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onMove(first.verseId, "previous")}
                          aria-label={t("toPrevious", { reference: name(first.verseId) })}
                          title={t("toPrevious", { reference: name(first.verseId) })}
                        >
                          <ArrowLeftIcon aria-hidden />
                          <span className="max-w-40 truncate">{name(first.verseId)}</span>
                        </Button>
                      ) : null}
                      {toNext ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="ms-auto"
                          onClick={() => onMove(last.verseId, "next")}
                          aria-label={t("toNext", { reference: name(last.verseId) })}
                          title={t("toNext", { reference: name(last.verseId) })}
                        >
                          <span className="max-w-40 truncate">{name(last.verseId)}</span>
                          <ArrowRightIcon aria-hidden />
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}

/**
 * The real projector stage for one slide, drawn once the card is near the screen (a long
 * list has many slides, and each stage has its own background).
 */
function PreviewStage({ state }: { state: DisplayState }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [near]);
  return (
    <div ref={ref} className="absolute inset-0">
      {near ? <Stage state={state} animate={false} testIdPrefix="verse-preview" /> : null}
    </div>
  );
}

/** A row of radio buttons that looks like a segmented control. */
function Segmented({
  name,
  value,
  options,
  onChange,
  labelledBy,
  testId,
}: {
  name: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  labelledBy?: string;
  testId?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className="inline-flex w-fit flex-wrap gap-1 rounded-lg border border-border bg-surface-sunken p-1"
      data-testid={testId}
    >
      {options.map((o) => (
        <label
          key={o.value}
          className="relative inline-flex h-9 min-w-10 cursor-pointer items-center justify-center rounded-md px-3 text-sm font-medium text-text-secondary transition-colors hover:text-text-primary has-[:checked]:bg-surface-elevated has-[:checked]:text-text-primary has-[:checked]:shadow-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="sr-only"
          />
          {o.label}
        </label>
      ))}
    </div>
  );
}
