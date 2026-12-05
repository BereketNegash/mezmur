import { BookOpenIcon, MegaphoneIcon, MusicIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { CrossMark } from "@/components/layout/cross-mark";
import { cn } from "@/lib/utils";

const SLIDES = [1, 2, 3] as const;

/**
 * The hero's moving picture of the product: a projector showing worship lyrics that change
 * every few seconds, and the Worship Studio card where the matching slide lights up.
 * Pure markup + CSS (no JavaScript); a still picture when the visitor prefers less motion.
 * The lyrics are original lines written for this illustration.
 */
export async function HeroDemo() {
  const t = await getTranslations("home.demo");
  const slide = (n: (typeof SLIDES)[number]) => ({
    a: t(`slide${n}a`),
    b: t(`slide${n}b`),
    en: t(`slide${n}en`),
  });

  return (
    <figure className="relative mx-auto w-full max-w-xl lg:max-w-none" data-testid="hero-demo">
      <figcaption className="sr-only">{t("description")}</figcaption>
      <div aria-hidden className="relative sm:pb-40">
        {/* Soft light behind the screen */}
        <div className="absolute -inset-x-10 -top-10 bottom-10 -z-10 rounded-[3rem] bg-[radial-gradient(closest-side,rgb(124_112_255/0.35),transparent)] blur-2xl" />

        {/* Projector */}
        <div className="mb-3 flex items-center gap-2 text-xs font-medium text-text-secondary">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-danger opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex size-2 rounded-full bg-danger" />
          </span>
          {t("projector")} · {t("live")}
        </div>
        <div className="[container-type:inline-size] relative aspect-video overflow-hidden rounded-xl shadow-2xl ring-1 shadow-black/60 ring-white/15">
          <div className="mz-stage-bg absolute inset-0" />
          <div className="mz-stage-rays absolute inset-0" />
          <div className="absolute inset-0 bg-black/15" />
          <div className="absolute inset-0">
            {SLIDES.map((n) => {
              const s = slide(n);
              return (
                <div
                  key={n}
                  lang="am"
                  className="mz-demo-slide mz-stage-text absolute inset-0 flex flex-col items-center justify-center px-[6cqw] text-center text-white"
                >
                  <p className="text-[5.4cqw] leading-[1.45] font-semibold">{s.a}</p>
                  <p className="text-[5.4cqw] leading-[1.45] font-semibold">{s.b}</p>
                  <p lang="en" className="mt-[1.6cqw] text-[2.5cqw] font-medium text-white/75">
                    {s.en}
                  </p>
                </div>
              );
            })}
          </div>
          {/* Church name in the corner (the studio card below covers the left side) */}
          <div className="absolute inset-x-0 bottom-[3cqw] flex items-center justify-end gap-[1cqw] pe-[4cqw] text-[1.9cqw] font-medium tracking-wide text-white/75">
            <CrossMark className="size-[2.2cqw]" variant="gold" />
            {t("church")}
          </div>
        </div>

        {/* Worship Studio card: below the projector on phones, overlapping it on wider screens */}
        <div className="relative mt-4 rounded-2xl border border-white/10 bg-[#0d1426]/95 shadow-2xl ring-1 shadow-black/60 ring-white/5 backdrop-blur sm:absolute sm:bottom-0 sm:-left-8 sm:mt-0 sm:w-[76%]">
          <div className="flex items-center gap-2 border-b border-white/8 px-4 py-2.5">
            <span className="flex gap-1.5">
              <span className="size-2.5 rounded-full bg-white/15" />
              <span className="size-2.5 rounded-full bg-white/15" />
              <span className="size-2.5 rounded-full bg-white/15" />
            </span>
            <span className="ms-2 text-xs font-semibold text-text-primary">{t("studio")}</span>
            <span className="ms-auto rounded-full bg-danger/15 px-2 py-0.5 text-[10px] font-semibold text-danger">
              {t("live")}
            </span>
          </div>
          <div className="grid grid-cols-[38%_1fr] gap-3 p-3">
            <div className="grid content-start gap-1.5">
              <p className="px-1 text-[10px] font-medium tracking-wide text-text-muted uppercase">
                {t("service")}
              </p>
              {[
                { icon: MusicIcon, label: t("itemSong"), active: true },
                { icon: BookOpenIcon, label: t("itemScripture") },
                { icon: MegaphoneIcon, label: t("itemNotice") },
              ].map(({ icon: Icon, label, active }) => (
                <div
                  key={label}
                  className={cn(
                    "flex items-center gap-2 truncate rounded-md px-2 py-1.5 text-[11px]",
                    active ? "bg-accent/20 text-text-primary" : "text-text-secondary",
                  )}
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {SLIDES.map((n) => {
                const s = slide(n);
                return (
                  <div
                    key={n}
                    lang="am"
                    className="mz-demo-live relative flex aspect-video items-center justify-center overflow-hidden rounded-md border border-white/8 bg-gradient-to-br from-[#262560] to-[#123552] px-1 text-center text-[7px] leading-snug text-white/90 sm:text-[8px]"
                  >
                    <span className="line-clamp-2">{s.a}</span>
                  </div>
                );
              })}
              <div className="col-span-3 mt-1 flex items-center gap-1.5 text-[10px] text-text-muted">
                {[
                  ["B", t("black")],
                  ["C", t("clear")],
                  ["L", t("logo")],
                ].map(([key, label]) => (
                  <span
                    key={key}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 px-1.5 py-0.5"
                  >
                    <kbd className="rounded bg-white/10 px-1 font-sans text-[9px] text-text-secondary">
                      {key}
                    </kbd>
                    {label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}
