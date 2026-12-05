"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { letterbox, stageSize } from "@/lib/presentation/aspect";
import type { DisplayState, SlideContent } from "@/lib/presentation/schema";
import { footerMetrics } from "@/lib/presentation/themes";
import { cn } from "@/lib/utils";

import { CrossMark } from "@/components/layout/cross-mark";

import { BackgroundLayer } from "./background-layer";
import { FittedText } from "./fitted-text";
import { FittedVerses } from "./fitted-verses";

/** Transition timings (all ≤ 400 ms, CSS opacity/transform only — Spec §9.7). */
const TRANSITIONS = {
  none: { in: null, out: null, ms: 0 },
  fade: { in: "mezmur-fade-in", out: null, ms: 300 },
  crossfade: { in: "mezmur-fade-in", out: "mezmur-fade-out", ms: 350 },
  slide: { in: "mezmur-slide-in", out: "mezmur-fade-out", ms: 350 },
  minimal: { in: "mezmur-fade-in", out: "mezmur-fade-out", ms: 120 },
} as const;

interface Layer {
  slide: SlideContent;
  leaving: boolean;
}

/**
 * Renders what the audience sees, letterboxed into its container. Layout happens on a
 * fixed reference stage (1920 on the long side) and is scaled, so the studio previews
 * and the projector look identical.
 */
export function Stage({
  state,
  animate = true,
  className,
  testIdPrefix,
  emptyLabel,
}: {
  state: DisplayState | null;
  /** Background animation (off in small studio thumbnails to save CPU). */
  animate?: boolean;
  className?: string;
  testIdPrefix?: string;
  /** Shown when there is no presenter state yet. */
  emptyLabel?: string;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => setViewport({ width: el.clientWidth, height: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const theme = state?.theme;
  const stage = theme ? stageSize(theme.aspect) : { width: 1920, height: 1080 };
  const box = letterbox(stage, viewport);
  // The church-name footer: hidden on the logo screen (which shows the name already).
  const showFooter = Boolean(theme?.footer.enabled && state?.logoText && !state.logo);

  return (
    <div
      ref={viewportRef}
      className={cn("relative h-full w-full overflow-hidden bg-black", className)}
      data-testid={testIdPrefix ? `${testIdPrefix}-viewport` : undefined}
    >
      {state && theme && box.scale > 0 ? (
        <div
          className="absolute overflow-hidden"
          data-testid={testIdPrefix ? `${testIdPrefix}-stage` : undefined}
          style={{
            left: box.offsetX,
            top: box.offsetY,
            width: stage.width,
            height: stage.height,
            transform: `scale(${box.scale})`,
            transformOrigin: "0 0",
          }}
        >
          <BackgroundLayer
            settings={theme.background}
            width={stage.width}
            height={stage.height}
            animate={animate}
          />
          <TextLayers
            state={state}
            testIdPrefix={testIdPrefix}
            padding={(Math.min(stage.width, stage.height) * theme.safeArea) / 100}
            bottomReserve={showFooter ? footerMetrics(theme).reserve : 0}
          />
          {showFooter ? (
            <FooterLayer
              text={state.logoText}
              theme={theme}
              padding={(Math.min(stage.width, stage.height) * theme.safeArea) / 100}
              testId={testIdPrefix ? `${testIdPrefix}-footer` : undefined}
            />
          ) : null}
          {state.logo ? (
            <LogoLayer
              text={state.logoText}
              url={state.logoUrl}
              testId={testIdPrefix ? `${testIdPrefix}-logo` : undefined}
            />
          ) : null}
          <div
            aria-hidden
            data-testid={testIdPrefix ? `${testIdPrefix}-black` : undefined}
            data-on={state.black ? "true" : "false"}
            className="absolute inset-0 bg-black transition-opacity duration-200"
            style={{ opacity: state.black ? 1 : 0, pointerEvents: "none" }}
          />
        </div>
      ) : emptyLabel ? (
        <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-white/50">
          {emptyLabel}
        </div>
      ) : null}
    </div>
  );
}

function TextLayers({
  state,
  padding,
  bottomReserve,
  testIdPrefix,
}: {
  state: DisplayState;
  padding: number;
  bottomReserve: number;
  testIdPrefix?: string;
}) {
  const transition = TRANSITIONS[state.theme.transition];
  const visible = state.clear || state.logo ? null : state.slide;
  const [layers, setLayers] = useState<Layer[]>(() =>
    visible ? [{ slide: visible, leaving: false }] : [],
  );
  const currentKey = visible ? `${visible.key}` : null;

  // Swap layers when the visible slide changes; keep the old one only while it fades out.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLayers((prev) => {
      const old = prev.filter((l) => !l.leaving).map((l) => ({ ...l, leaving: true }));
      const keep = transition.out ? old : [];
      return visible ? [...keep, { slide: visible, leaving: false }] : keep;
    });
    if (!transition.ms) return;
    const timer = setTimeout(
      () => setLayers((prev) => prev.filter((l) => !l.leaving)),
      transition.ms + 30,
    );
    return () => clearTimeout(timer);
    // Re-run only when the slide identity or its content/theme changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKey, visible?.lines.join("\n"), visible?.secondary, transition]);

  return (
    <div
      className="absolute"
      style={{ top: padding, left: padding, right: padding, bottom: padding + bottomReserve }}
    >
      {layers.map((layer) => (
        <div
          key={`${layer.slide.key}-${layer.leaving ? "out" : "in"}`}
          className="absolute inset-0"
          data-leaving={layer.leaving ? "true" : undefined}
          style={{
            animation:
              layer.leaving && transition.out
                ? `${transition.out} ${transition.ms}ms ease-out forwards`
                : !layer.leaving && transition.in
                  ? `${transition.in} ${transition.ms}ms ease-out both`
                  : undefined,
          }}
        >
          {layer.slide.verses ? (
            <FittedVerses
              slide={layer.slide}
              verses={layer.slide.verses}
              theme={state.theme}
              padding={padding}
              bottomReserve={bottomReserve}
              testId={testIdPrefix && !layer.leaving ? `${testIdPrefix}-text` : undefined}
            />
          ) : (
            <FittedText
              slide={layer.slide}
              theme={state.theme}
              testId={testIdPrefix && !layer.leaving ? `${testIdPrefix}-text` : undefined}
            />
          )}
        </div>
      ))}
    </div>
  );
}

function LogoLayer({ text, url, testId }: { text: string; url: string | null; testId?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center gap-12 text-white"
      style={{ animation: "mezmur-fade-in 300ms ease-out both" }}
      data-testid={testId}
    >
      <div
        style={{
          filter:
            "drop-shadow(0 0 28px rgba(233,196,106,0.55)) drop-shadow(0 6px 18px rgba(0,0,0,0.5))",
        }}
      >
        {url && !failed ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
          <img
            src={url}
            alt=""
            className="max-h-[360px] max-w-[720px] object-contain"
            onError={() => setFailed(true)}
            data-testid="logo-image"
          />
        ) : (
          <CrossMark variant="gold" className="h-[240px] w-[240px]" />
        )}
      </div>
      {text ? (
        <div
          className="max-w-[80%] text-center font-semibold"
          style={{ fontSize: 84, lineHeight: 1.4, textShadow: "0 4px 18px rgba(0,0,0,0.6)" }}
        >
          {text}
        </div>
      ) : null}
    </div>
  );
}

function FooterLayer({
  text,
  theme,
  padding,
  testId,
}: {
  text: string;
  theme: DisplayState["theme"];
  padding: number;
  testId?: string;
}) {
  const { fontSize } = footerMetrics(theme);
  const t = theme.typography;
  const justify =
    theme.footer.align === "left"
      ? "flex-start"
      : theme.footer.align === "right"
        ? "flex-end"
        : "center";
  return (
    <div
      className="absolute flex items-center"
      style={{ left: padding, right: padding, bottom: padding * 0.6, justifyContent: justify }}
      data-testid={testId}
    >
      <div
        className="flex items-center"
        style={{
          gap: fontSize * 0.45,
          fontSize,
          lineHeight: 1.4,
          color: t.color,
          opacity: 0.85,
          fontFamily: "var(--font-noto-sans-ethiopic), var(--font-inter), sans-serif",
          fontWeight: 500,
          textShadow: t.shadow ? "0 0.04em 0.14em rgba(0,0,0,0.85)" : undefined,
          whiteSpace: "nowrap",
          maxWidth: "100%",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        <CrossMark className="size-[0.9em] shrink-0" />
        <span className="truncate">{text}</span>
      </div>
    </div>
  );
}
