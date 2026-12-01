/**
 * Moving built-in backgrounds: drawn in code as seamless loops, like a short video that
 * repeats. Every movement completes a whole number of cycles per `period`, so the frame at
 * time t and at t + period are identical — no jump when the loop restarts. Original
 * artwork, nothing to license or download, and it works offline.
 */
export const MOTION_KINDS = ["aurora", "rays", "waves", "clouds", "embers", "silk"] as const;
export type MotionKind = (typeof MOTION_KINDS)[number];

export interface MotionConfig {
  kind: MotionKind;
  /** Accent colours (rgba strings). */
  colors: string[];
  /** Seconds per loop at speed 1. */
  period: number;
}

const TAU = Math.PI * 2;

/** Position in the loop, 0 ≤ phase < 1. */
export function loopPhase(seconds: number, period: number): number {
  const p = (seconds % period) / period;
  return p < 0 ? p + 1 : p;
}

/** The minimal canvas API the drawings use (lets tests record calls). */
export type MotionContext = Pick<
  CanvasRenderingContext2D,
  | "beginPath"
  | "moveTo"
  | "lineTo"
  | "bezierCurveTo"
  | "closePath"
  | "fill"
  | "arc"
  | "createLinearGradient"
  | "createRadialGradient"
  | "clearRect"
> & {
  fillStyle: CanvasRenderingContext2D["fillStyle"];
  globalAlpha: number;
  globalCompositeOperation: CanvasRenderingContext2D["globalCompositeOperation"];
};

// Deterministic pseudo-random numbers so every window draws the same picture.
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const wave = (phase: number, cycles: number, offset = 0) =>
  Math.sin(TAU * (phase * cycles + offset));

function softBand(
  ctx: MotionContext,
  w: number,
  center: (x: number) => number,
  thickness: (x: number) => number,
  color: string,
  maxThickness: number,
  midY: number,
) {
  const steps = 48;
  const gradient = ctx.createLinearGradient(0, midY - maxThickness, 0, midY + maxThickness);
  gradient.addColorStop(0, "rgba(0,0,0,0)");
  gradient.addColorStop(0.5, color);
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * w;
    const y = center(x) - thickness(x);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const x = (i / steps) * w;
    ctx.lineTo(x, center(x) + thickness(x));
  }
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();
}

function aurora(ctx: MotionContext, w: number, h: number, phase: number, colors: string[]) {
  ctx.globalCompositeOperation = "lighter";
  colors.forEach((color, i) => {
    const mid = h * (0.32 + i * 0.12);
    const amp = h * (0.08 + i * 0.02);
    const thick = h * 0.09;
    softBand(
      ctx,
      w,
      (x) =>
        mid + amp * Math.sin(TAU * ((x / w) * (1 + i * 0.35)) + TAU * phase * (i % 2 ? -1 : 1) + i),
      (x) => thick * (0.65 + 0.35 * Math.sin(TAU * ((x / w) * 2 + phase * 2 + i * 0.3))),
      color,
      thick + amp + h * 0.05,
      mid,
    );
  });
  ctx.globalCompositeOperation = "source-over";
}

function rays(ctx: MotionContext, w: number, h: number, phase: number, colors: string[]) {
  const ox = w * 0.5;
  const oy = -h * 0.12;
  const length = Math.hypot(w, h) * 1.1;
  const count = 14;
  const rand = seeded(7);
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < count; i++) {
    const base = Math.PI / 2 + (i / (count - 1) - 0.5) * 1.9 + (rand() - 0.5) * 0.08;
    const angle = base + 0.05 * wave(phase, 1, i / count);
    const spread = 0.018 + 0.02 * rand();
    const alpha = 0.06 + 0.07 * (0.5 + 0.5 * wave(phase, 2, rand()));
    const gradient = ctx.createLinearGradient(
      ox,
      oy,
      ox + Math.cos(angle) * length,
      oy + Math.sin(angle) * length,
    );
    gradient.addColorStop(0, colors[i % colors.length]!);
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = alpha * 4;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + Math.cos(angle - spread) * length, oy + Math.sin(angle - spread) * length);
    ctx.lineTo(ox + Math.cos(angle + spread) * length, oy + Math.sin(angle + spread) * length);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const glow = ctx.createRadialGradient(ox, 0, 0, ox, 0, h * (0.55 + 0.05 * wave(phase, 1)));
  glow.addColorStop(0, colors[0]!);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(ox, 0, h * 0.6, 0, TAU);
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";
}

function waves(ctx: MotionContext, w: number, h: number, phase: number, colors: string[]) {
  colors.forEach((color, j) => {
    const base = h * (0.42 + j * 0.15);
    const amp = h * (0.035 + j * 0.012);
    const cycles = j % 2 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i <= 48; i++) {
      const x = (i / 48) * w;
      const y =
        base +
        amp * Math.sin(TAU * ((x / w) * (1.5 + j * 0.5) + phase * cycles * (j + 1))) +
        amp * 0.4 * Math.sin(TAU * ((x / w) * 3.2 - phase * 2 + j));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  });
}

function clouds(ctx: MotionContext, w: number, h: number, phase: number, colors: string[]) {
  const rand = seeded(11);
  for (let i = 0; i < 9; i++) {
    const r = h * (0.22 + rand() * 0.3);
    const y = h * (0.15 + rand() * 0.75);
    // Each cloud crosses the screen exactly once (or twice) per loop.
    const laps = i % 3 === 0 ? 2 : 1;
    const span = w + 2 * r;
    const x = ((rand() + phase * laps) % 1) * span - r;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, colors[i % colors.length]!);
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
}

function embers(ctx: MotionContext, w: number, h: number, phase: number, colors: string[]) {
  const rand = seeded(23);
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 46; i++) {
    const laps = 1 + (i % 2);
    const r = h * (0.006 + rand() * 0.014);
    const x0 = rand() * w;
    const start = rand();
    const sway = w * (0.01 + rand() * 0.025);
    const offset = rand();
    const y = h + r * 4 - ((start + phase * laps) % 1) * (h + r * 8);
    const x = x0 + sway * wave(phase, 2, offset);
    const alpha = 0.45 + 0.55 * (0.5 + 0.5 * wave(phase, 3, offset));
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
    gradient.addColorStop(0, colors[i % colors.length]!);
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = alpha;
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, r * 4, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

function silk(ctx: MotionContext, w: number, h: number, phase: number, colors: string[]) {
  ctx.globalCompositeOperation = "lighter";
  colors.forEach((color, i) => {
    const o = i * 0.27;
    const y0 = h * (0.2 + 0.6 * (0.5 + 0.5 * wave(phase, 1, o)));
    const y1 = h * (0.5 + 0.4 * wave(phase, 1, o + 0.3));
    const y2 = h * (0.5 - 0.4 * wave(phase, 1, o + 0.55));
    const y3 = h * (0.2 + 0.6 * (0.5 + 0.5 * wave(phase, 1, o + 0.8)));
    const thick = h * (0.12 + 0.05 * wave(phase, 2, o));
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, "rgba(0,0,0,0)");
    gradient.addColorStop(0.5, color);
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(w * 0.33, y1, w * 0.66, y2, w, y3);
    ctx.lineTo(w, y3 + thick);
    ctx.bezierCurveTo(w * 0.66, y2 + thick, w * 0.33, y1 + thick, 0, y0 + thick);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
  });
  ctx.globalCompositeOperation = "source-over";
}

const DRAW: Record<
  MotionKind,
  (ctx: MotionContext, w: number, h: number, phase: number, colors: string[]) => void
> = { aurora, rays, waves, clouds, embers, silk };

/** Draws one frame of the loop at `phase` (0–1) over a transparent canvas. */
export function drawMotion(
  ctx: MotionContext,
  config: MotionConfig,
  width: number,
  height: number,
  phase: number,
): void {
  ctx.clearRect(0, 0, width, height);
  DRAW[config.kind](ctx, width, height, phase, config.colors);
}
