import { describe, expect, it } from "vitest";

import { BACKGROUNDS } from "@/lib/presentation/backgrounds";
import { drawMotion, loopPhase, MOTION_KINDS, type MotionContext } from "@/lib/presentation/motion";

/** A fake canvas that records every drawing call and its numbers. */
function recorder() {
  const calls: (string | number)[][] = [];
  const gradient = (name: string, args: number[]) => {
    calls.push([name, ...args]);
    return { addColorStop: (o: number, c: string) => calls.push(["stop", o, c]) };
  };
  const ctx = {
    beginPath: () => calls.push(["beginPath"]),
    moveTo: (x: number, y: number) => calls.push(["moveTo", x, y]),
    lineTo: (x: number, y: number) => calls.push(["lineTo", x, y]),
    bezierCurveTo: (...a: number[]) => calls.push(["bezier", ...a]),
    closePath: () => calls.push(["closePath"]),
    fill: () => calls.push(["fill"]),
    arc: (...a: number[]) => calls.push(["arc", ...a]),
    clearRect: (...a: number[]) => calls.push(["clear", ...a]),
    createLinearGradient: (...a: number[]) => gradient("linear", a),
    createRadialGradient: (...a: number[]) => gradient("radial", a),
    set fillStyle(_v: unknown) {
      calls.push(["fillStyle"]);
    },
    set globalAlpha(v: number) {
      calls.push(["alpha", v]);
    },
    set globalCompositeOperation(v: string) {
      calls.push(["composite", v]);
    },
  };
  return { ctx: ctx as unknown as MotionContext, calls };
}

function frame(kind: (typeof MOTION_KINDS)[number], phase: number) {
  const config = BACKGROUNDS.find((b) => b.motion?.kind === kind)!.motion!;
  const { ctx, calls } = recorder();
  drawMotion(ctx, config, 640, 360, phase);
  return calls;
}

describe("moving backgrounds", () => {
  it("every kind has a built-in background", () => {
    for (const kind of MOTION_KINDS)
      expect(
        BACKGROUNDS.some((b) => b.motion?.kind === kind),
        kind,
      ).toBe(true);
  });

  it.each(MOTION_KINDS)("%s repeats seamlessly: the end of the loop matches its start", (kind) => {
    const start = frame(kind, 0);
    const end = frame(kind, 1);
    expect(end.length).toBe(start.length);
    end.forEach((call, i) => {
      call.forEach((value, j) => {
        const expected = start[i]![j]!;
        if (typeof value === "number") expect(value).toBeCloseTo(expected as number, 6);
        else expect(value).toBe(expected);
      });
    });
  });

  it.each(MOTION_KINDS)("%s actually moves during the loop", (kind) => {
    expect(JSON.stringify(frame(kind, 0.25))).not.toBe(JSON.stringify(frame(kind, 0)));
  });

  it("maps time onto the loop", () => {
    expect(loopPhase(0, 10)).toBe(0);
    expect(loopPhase(2.5, 10)).toBeCloseTo(0.25);
    expect(loopPhase(12.5, 10)).toBeCloseTo(0.25);
    expect(loopPhase(-2.5, 10)).toBeCloseTo(0.75);
  });
});
