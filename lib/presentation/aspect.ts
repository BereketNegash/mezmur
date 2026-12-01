import type { Aspect } from "./schema";

/** Common screen shapes, including wide LED walls (Spec §9.6). */
export const ASPECT_PRESETS: { id: string; aspect: Aspect; led?: boolean }[] = [
  { id: "16:9", aspect: { w: 16, h: 9 } },
  { id: "16:10", aspect: { w: 16, h: 10 } },
  { id: "4:3", aspect: { w: 4, h: 3 } },
  { id: "9:16", aspect: { w: 9, h: 16 } },
  { id: "21:9", aspect: { w: 21, h: 9 } },
  { id: "32:9", aspect: { w: 32, h: 9 }, led: true },
  { id: "3:1", aspect: { w: 3, h: 1 }, led: true },
  { id: "4:1", aspect: { w: 4, h: 1 }, led: true },
];

/** Longest stage side, in reference pixels. Layout happens at this size, then scales. */
export const REFERENCE_SIZE = 1920;

export function aspectId(aspect: Aspect): string {
  return `${aspect.w}:${aspect.h}`;
}

export function presetFor(aspect: Aspect) {
  return ASPECT_PRESETS.find((p) => p.aspect.w * aspect.h === p.aspect.h * aspect.w);
}

/** Stage size in reference pixels (the longer side is 1920). */
export function stageSize(aspect: Aspect): { width: number; height: number } {
  const ratio = aspect.w / aspect.h;
  return ratio >= 1
    ? { width: REFERENCE_SIZE, height: Math.round(REFERENCE_SIZE / ratio) }
    : { width: Math.round(REFERENCE_SIZE * ratio), height: REFERENCE_SIZE };
}

/** Scale and offsets to letterbox the stage into a viewport (black bars elsewhere). */
export function letterbox(
  stage: { width: number; height: number },
  viewport: { width: number; height: number },
): { scale: number; offsetX: number; offsetY: number } {
  if (viewport.width <= 0 || viewport.height <= 0) return { scale: 0, offsetX: 0, offsetY: 0 };
  const scale = Math.min(viewport.width / stage.width, viewport.height / stage.height);
  return {
    scale,
    offsetX: (viewport.width - stage.width * scale) / 2,
    offsetY: (viewport.height - stage.height * scale) / 2,
  };
}

/** Parses "W:H" (custom ratios); returns null for anything else. */
export function parseAspect(text: string): Aspect | null {
  const match = text.trim().match(/^(\d{1,3}(?:\.\d+)?)\s*[:x×/]\s*(\d{1,3}(?:\.\d+)?)$/);
  if (!match) return null;
  const w = Number(match[1]);
  const h = Number(match[2]);
  if (!(w >= 1 && w <= 100 && h >= 1 && h <= 100)) return null;
  const ratio = w / h;
  return ratio >= 0.25 && ratio <= 6 ? { w, h } : null;
}
