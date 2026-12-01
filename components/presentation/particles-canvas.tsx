"use client";

import { useEffect, useRef } from "react";

import type { ParticleConfig } from "@/lib/presentation/backgrounds";

interface Particle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  color: string;
  phase: number;
}

/** Lightweight canvas particles (stars, gold dust, bokeh). Draws in reference px. */
export function ParticlesCanvas({
  config,
  width,
  height,
  speed,
  animate,
}: {
  config: ParticleConfig;
  width: number;
  height: number;
  speed: number;
  animate: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    // Deterministic field so the studio preview and the display look the same.
    let seed = 42;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const particles: Particle[] = Array.from({ length: config.count }, () => {
      const angle = rand() * Math.PI * 2;
      return {
        x: rand() * width,
        y: rand() * height,
        r: config.size[0] + rand() * (config.size[1] - config.size[0]),
        vx: Math.cos(angle) * config.drift * (0.4 + rand() * 0.6),
        vy: Math.sin(angle) * config.drift * (0.4 + rand() * 0.6) - config.drift * 0.2,
        color: config.colors[Math.floor(rand() * config.colors.length)]!,
        phase: rand() * Math.PI * 2,
      };
    });

    let frame = 0;
    let last = performance.now();
    let pixelScale = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // Draw at the on-screen size (cheap in small previews), in reference coordinates.
      pixelScale = Math.max(0.1, Math.min(1, (rect.width * dpr) / width));
      canvas.width = Math.round(width * pixelScale);
      canvas.height = Math.round(height * pixelScale);
    };

    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      ctx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        if (animate) {
          p.x = (p.x + p.vx * dt * speed + width) % width;
          p.y = (p.y + p.vy * dt * speed + height) % height;
        }
        const alpha = config.twinkle ? 0.55 + 0.45 * Math.sin(now / 900 + p.phase) : 1;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.shadowBlur = config.glow;
        ctx.shadowColor = p.color;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (animate && speed > 0) frame = requestAnimationFrame(draw);
    };

    resize();
    const observer = new ResizeObserver(() => {
      resize();
      if (!animate || speed === 0) draw(performance.now());
    });
    observer.observe(canvas);
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [config, width, height, speed, animate]);

  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />;
}
