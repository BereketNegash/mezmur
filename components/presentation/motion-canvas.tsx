"use client";

import { useEffect, useRef } from "react";

import type { MotionConfig } from "@/lib/presentation/backgrounds";
import { drawMotion, loopPhase } from "@/lib/presentation/motion";

/** Frames per second for moving backgrounds: smooth for slow motion, light on old laptops. */
const FPS = 30;
/** Drawn small and scaled up: soft light and colour need few pixels. */
const MAX_LONG_SIDE = 640;

/**
 * A moving built-in background (a seamless loop). Thumbnails (`animate` false) and speed 0
 * show a still frame.
 */
export function MotionCanvas({
  config,
  width,
  height,
  speed,
  animate,
}: {
  config: MotionConfig;
  width: number;
  height: number;
  speed: number;
  animate: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const scale = Math.min(1, MAX_LONG_SIDE / Math.max(width, height, 1));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));

    const paint = () =>
      drawMotion(
        ctx,
        config,
        canvas.width,
        canvas.height,
        loopPhase(elapsed.current, config.period),
      );
    paint();
    if (!animate || speed <= 0) return;

    let frame = 0;
    let last = performance.now();
    let lastPaint = 0;
    const tick = (now: number) => {
      // Accumulate time so changing the speed never makes the picture jump.
      elapsed.current += (Math.min(0.1, (now - last) / 1000) * speed) % config.period;
      last = now;
      if (now - lastPaint >= 1000 / FPS - 2) {
        lastPaint = now;
        paint();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [config, width, height, speed, animate]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="absolute inset-0 h-full w-full"
      data-motion={config.kind}
    />
  );
}
