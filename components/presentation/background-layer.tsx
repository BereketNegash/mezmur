"use client";

import { memo } from "react";

import { backgroundById } from "@/lib/presentation/backgrounds";
import type { BackgroundSettings } from "@/lib/presentation/schema";

import { ParticlesCanvas } from "./particles-canvas";

/**
 * Background, filters and darkening overlay. Memoized on its settings so changing slides
 * never re-renders (or reloads) the background (Spec §9.6).
 */
export const BackgroundLayer = memo(function BackgroundLayer({
  settings,
  width,
  height,
  animate,
}: {
  settings: BackgroundSettings;
  width: number;
  height: number;
  animate: boolean;
}) {
  const background = backgroundById(settings.id);
  const pan = background.pan && settings.speed > 0 && animate ? background.pan / settings.speed : 0;
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden" data-background={background.id}>
      <div
        className="absolute"
        style={{
          inset: settings.blur ? `-${settings.blur * 2}px` : 0,
          background: background.css,
          backgroundSize: background.pan ? "400% 400%" : undefined,
          animation: pan ? `mezmur-bg-pan ${pan}s ease-in-out infinite alternate` : undefined,
          filter: `brightness(${settings.brightness})${settings.blur ? ` blur(${settings.blur}px)` : ""}`,
        }}
      />
      {background.particles ? (
        <div className="absolute inset-0" style={{ filter: `brightness(${settings.brightness})` }}>
          <ParticlesCanvas
            config={background.particles}
            width={width}
            height={height}
            speed={settings.speed}
            animate={animate}
          />
        </div>
      ) : null}
      {settings.overlay > 0 ? (
        <div
          className="absolute inset-0"
          style={{ backgroundColor: `rgba(0,0,0,${settings.overlay})` }}
        />
      ) : null}
    </div>
  );
});
