"use client";

import { memo, useEffect, useRef, useState } from "react";

import { backgroundById } from "@/lib/presentation/backgrounds";
import { DEFAULT_FALLBACK } from "@/lib/presentation/resolve";
import type { BackgroundSettings } from "@/lib/presentation/schema";

import { MotionCanvas } from "./motion-canvas";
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
  if (settings.id.startsWith("upload:") && settings.src && settings.kind)
    // Keyed by URL so a new file gets a fresh "failed" state.
    return <UploadedBackground key={settings.src} settings={settings} animate={animate} />;
  return <BuiltInBackground settings={settings} width={width} height={height} animate={animate} />;
});

/**
 * A church's uploaded image or looping video (muted, inline, autoplay-safe). If it can't be
 * loaded, the theme's built-in fallback is shown instead (Spec §9.7).
 */
function UploadedBackground({
  settings,
  animate,
}: {
  settings: BackgroundSettings;
  animate: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rate = Math.min(Math.max(settings.speed || 1, 0.25), 2);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = rate;
    if (animate && settings.speed > 0) void video.play().catch(() => undefined);
    else video.pause();
  }, [animate, rate, settings.speed]);

  if (failed)
    return (
      <BuiltInBackground
        settings={{ ...settings, id: settings.fallback ?? DEFAULT_FALLBACK }}
        width={0}
        height={0}
        animate={animate}
      />
    );

  const media = {
    className: "absolute h-full w-full object-cover",
    style: {
      inset: settings.blur ? `-${settings.blur * 2}px` : 0,
      width: settings.blur ? `calc(100% + ${settings.blur * 4}px)` : undefined,
      height: settings.blur ? `calc(100% + ${settings.blur * 4}px)` : undefined,
      filter: `brightness(${settings.brightness})${settings.blur ? ` blur(${settings.blur}px)` : ""}`,
    },
    onError: () => setFailed(true),
  };
  return (
    <div
      aria-hidden
      className="absolute inset-0 overflow-hidden bg-black"
      data-background={settings.id}
      data-background-kind={settings.kind}
    >
      {settings.kind === "video" ? (
        <video
          ref={videoRef}
          {...media}
          // A thumbnail shows the first frame instead of playing.
          src={animate ? settings.src : `${settings.src}#t=0.1`}
          muted
          loop
          playsInline
          autoPlay={animate}
          preload={animate ? "auto" : "metadata"}
          disablePictureInPicture
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- signed storage URL, no optimizer
        <img {...media} src={settings.src} alt="" decoding="async" />
      )}
      {settings.overlay > 0 ? (
        <div
          className="absolute inset-0"
          style={{ backgroundColor: `rgba(0,0,0,${settings.overlay})` }}
        />
      ) : null}
    </div>
  );
}

function BuiltInBackground({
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
      {background.motion ? (
        <div className="absolute inset-0" style={{ filter: `brightness(${settings.brightness})` }}>
          <MotionCanvas
            config={background.motion}
            width={width}
            height={height}
            speed={settings.speed}
            animate={animate}
          />
        </div>
      ) : null}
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
}
