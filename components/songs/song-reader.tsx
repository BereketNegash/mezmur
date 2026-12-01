"use client";

import {
  AArrowDownIcon,
  AArrowUpIcon,
  HeartIcon,
  MonitorPlayIcon,
  MoonIcon,
  PencilIcon,
  SunIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants, IconButton } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { Link } from "@/i18n/navigation";
import { isDefaultOrder } from "@/lib/songs/arrangement";
import { sectionShortCode } from "@/lib/songs/sections";
import { setFavoriteAction, touchRecentSongAction } from "@/lib/songs/actions";
import type { SongDetail } from "@/lib/songs/queries";
import { cn } from "@/lib/utils";

import { useSectionName } from "./section-name";

const FONT_KEY = "mezmur.reading.fontSize";
const THEME_KEY = "mezmur.reading.theme";
const MIN = 14;
const MAX = 48;

function readStored<T>(key: string, fallback: T, parse: (v: string) => T | null): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (parse(raw) ?? fallback);
  } catch {
    return fallback;
  }
}

function store(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode or blocked storage: the setting just won't persist.
  }
}

/** Lyrics without the manual slide-break markers ("---"), which are for presenting. */
const readable = (lyrics: string) =>
  lyrics
    .split("\n")
    .filter((line) => line.trim() !== "---")
    .join("\n");

export function SongReader({
  song,
  canEdit,
  isDemo,
  signedIn = true,
}: {
  song: SongDetail;
  canEdit: boolean;
  isDemo: boolean;
  /** Guests can read and present; favourites and history need an account. */
  signedIn?: boolean;
}) {
  const t = useTranslations();
  const sectionName = useSectionName();
  const [fontSize, setFontSize] = useState(20);
  const [light, setLight] = useState(false);
  const [favorite, setFavorite] = useState(song.isFavorite);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    // Restore per-device reading preferences after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFontSize(
      readStored(FONT_KEY, 20, (v) => (Number(v) >= MIN && Number(v) <= MAX ? Number(v) : null)),
    );
    setLight(readStored(THEME_KEY, false, (v) => v === "light"));
    if (signedIn) void touchRecentSongAction(song.id);
  }, [song.id, signedIn]);

  const changeSize = (delta: number) => {
    const next = Math.min(MAX, Math.max(MIN, fontSize + delta));
    setFontSize(next);
    store(FONT_KEY, String(next));
  };

  const toggleTheme = () => {
    setLight((v) => {
      store(THEME_KEY, v ? "dark" : "light");
      return !v;
    });
  };

  const toggleFavorite = () => {
    const next = !favorite;
    setFavorite(next);
    startTransition(async () => {
      const result = await setFavoriteAction(song.id, next);
      if (!result.ok) {
        setFavorite(!next);
        toast.error(t("common.errors.generic"));
      }
    });
  };

  const customOrder = !isDefaultOrder(song.arrangement, song.sections);
  const byId = new Map(song.sections.map((s) => [s.id, s]));
  const lang = song.language === "en" ? "en" : "am";

  return (
    <article
      data-theme={light ? "light" : undefined}
      className="-mx-4 min-h-[60dvh] bg-surface px-4 py-5 text-text-primary sm:mx-0 sm:rounded-xl sm:border sm:border-border sm:px-8 sm:py-8"
    >
      <header className="grid gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="grid gap-1">
            <h1 lang={lang} className="text-2xl font-semibold sm:text-3xl" data-testid="song-title">
              {song.titleAm}
            </h1>
            {song.titleEn ? (
              <p lang="en" className="text-text-secondary">
                {song.titleEn}
              </p>
            ) : null}
            {song.artists.length ? (
              <p className="text-sm text-text-muted">
                {song.artists.map((a) => a.name).join(", ")}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-2">
            <a
              href={`/studio/quick?add=${song.id}`}
              className={cn(buttonVariants({ size: "sm" }), "hidden xl:inline-flex")}
              data-testid="present-song"
            >
              <MonitorPlayIcon aria-hidden />
              {t("song.present")}
            </a>
            {canEdit ? (
              <Link
                href={`/songs/${song.id}/edit`}
                className={buttonVariants({ variant: "secondary", size: "sm" })}
              >
                <PencilIcon aria-hidden />
                {t("song.edit")}
              </Link>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {song.categoryName ? <Badge>{song.categoryName}</Badge> : null}
          {song.key ? <Badge>{`${t("song.key")}: ${song.key}`}</Badge> : null}
          {song.tempo ? <Badge>{t("song.bpm", { tempo: song.tempo })}</Badge> : null}
          {isDemo ? <Badge variant="gold">{t("song.demo")}</Badge> : null}
        </div>

        <div
          className="flex flex-wrap items-center gap-1 border-y border-border py-2"
          role="toolbar"
          aria-label={t("song.textSize")}
        >
          <IconButton
            label={t("song.smaller")}
            onClick={() => changeSize(-2)}
            disabled={fontSize <= MIN}
          >
            <AArrowDownIcon />
          </IconButton>
          <IconButton
            label={t("song.larger")}
            onClick={() => changeSize(2)}
            disabled={fontSize >= MAX}
          >
            <AArrowUpIcon />
          </IconButton>
          <IconButton
            label={light ? t("song.darkMode") : t("song.lightMode")}
            onClick={toggleTheme}
            aria-pressed={light}
          >
            {light ? <MoonIcon /> : <SunIcon />}
          </IconButton>
          {signedIn ? (
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={toggleFavorite}
              disabled={pending}
              aria-pressed={favorite}
              data-testid="favorite-toggle"
            >
              <HeartIcon aria-hidden className={cn(favorite && "fill-current text-accent-text")} />
              {favorite ? t("song.removeFavorite") : t("song.addFavorite")}
            </Button>
          ) : null}
        </div>

        {customOrder ? (
          <p className="flex flex-wrap items-center gap-1.5 text-sm text-text-secondary">
            <span>{t("song.order")}:</span>
            {song.arrangement.map((id, i) => {
              const section = byId.get(id);
              return section ? (
                <Badge key={`${id}-${i}`} variant="accent">
                  {sectionShortCode(section)}
                </Badge>
              ) : null;
            })}
          </p>
        ) : null}
      </header>

      {song.sections.length === 0 ? (
        <p className="mt-8 text-text-muted">{t("song.noLyrics")}</p>
      ) : (
        <div className="mt-6 grid gap-7" style={{ fontSize: `${fontSize}px` }} data-testid="lyrics">
          {song.sections.map((section) => (
            <section key={section.id} aria-label={sectionName(section)}>
              <h2 className="mb-1 text-xs font-medium tracking-wide text-text-muted uppercase">
                {sectionName(section)}
              </h2>
              <p lang={lang} className="leading-[1.8] whitespace-pre-line">
                {readable(section.lyrics)}
              </p>
            </section>
          ))}
        </div>
      )}

      {song.copyrightOwner || song.rightsStatus !== "unknown" ? (
        <footer className="mt-10 grid gap-1 border-t border-border pt-4 text-xs text-text-muted">
          <span>
            {t("song.rights")}: {t(`rightsStatuses.${song.rightsStatus}`)}
          </span>
          {song.copyrightOwner ? (
            <span>{t("song.copyright", { owner: song.copyrightOwner })}</span>
          ) : null}
        </footer>
      ) : null}
    </article>
  );
}
