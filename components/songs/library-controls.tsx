"use client";

import { HeartIcon, SearchIcon, XIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePathname, useRouter } from "@/i18n/navigation";
import { SONG_LANGUAGES } from "@/lib/validation/song";
import { cn } from "@/lib/utils";

const ALL = "__all__";

/** Search box (debounced 250 ms) and filters. State lives in the URL, so results are shareable. */
type Option = { value: string; label: string };

export function LibraryControls({
  categories,
  artists,
  albums,
  showFavorites,
}: {
  categories: Option[];
  artists: Option[];
  albums: Option[];
  showFavorites: boolean;
}) {
  const t = useTranslations("library");
  const tLang = useTranslations("songLanguages");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "") next.delete(key);
      else next.set(key, value);
    }
    next.delete("page");
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  const onQuery = (value: string) => {
    setQuery(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => update({ q: value.trim() || null }), 250);
  };

  const category = params.get("category") ?? ALL;
  const artist = params.get("artist") ?? ALL;
  const album = params.get("album") ?? ALL;
  const lang = params.get("lang") ?? ALL;
  const sort = params.get("sort") ?? "relevance";
  const fav = params.get("fav") === "1";
  const filtered =
    category !== ALL ||
    artist !== ALL ||
    album !== ALL ||
    lang !== ALL ||
    fav ||
    sort !== "relevance";

  return (
    <div className="grid gap-3" aria-busy={pending || undefined}>
      <div className="relative">
        <SearchIcon
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchLabel")}
          className="h-11 pl-9 text-base"
          data-testid="library-search"
          enterKeyHint="search"
        />
        {pending ? (
          <span
            aria-hidden
            className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin rounded-full border-2 border-text-muted border-r-transparent"
          />
        ) : null}
      </div>
      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-label={t("filters.label")}
      >
        <Select value={category} onValueChange={(v) => update({ category: v === ALL ? null : v })}>
          <SelectTrigger aria-label={t("filters.category")} className="h-9 w-auto min-w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("filters.allCategories")}</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.value} value={c.value}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {artists.length > 0 ? (
          <Select value={artist} onValueChange={(v) => update({ artist: v === ALL ? null : v })}>
            <SelectTrigger aria-label={t("filters.artist")} className="h-9 w-auto min-w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("filters.allArtists")}</SelectItem>
              {artists.map((a) => (
                <SelectItem key={a.value} value={a.value}>
                  {a.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        {albums.length > 0 ? (
          <Select value={album} onValueChange={(v) => update({ album: v === ALL ? null : v })}>
            <SelectTrigger aria-label={t("filters.album")} className="h-9 w-auto min-w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("filters.allAlbums")}</SelectItem>
              {albums.map((a) => (
                <SelectItem key={a.value} value={a.value}>
                  {a.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <Select value={lang} onValueChange={(v) => update({ lang: v === ALL ? null : v })}>
          <SelectTrigger aria-label={t("filters.language")} className="h-9 w-auto min-w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("filters.allLanguages")}</SelectItem>
            {SONG_LANGUAGES.map((l) => (
              <SelectItem key={l} value={l}>
                {tLang(l)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(v) => update({ sort: v === "relevance" ? null : v })}>
          <SelectTrigger aria-label={t("filters.sort")} className="h-9 w-auto min-w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="relevance">{t("filters.sortRelevance")}</SelectItem>
            <SelectItem value="title">{t("filters.sortTitle")}</SelectItem>
            <SelectItem value="recent">{t("filters.sortRecent")}</SelectItem>
          </SelectContent>
        </Select>
        {showFavorites ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={fav}
            onClick={() => update({ fav: fav ? null : "1" })}
            className={cn("h-9", fav && "border-accent bg-accent-soft")}
          >
            <HeartIcon aria-hidden className={cn(fav && "fill-current text-accent-text")} />
            {t("filters.favoritesOnly")}
          </Button>
        ) : null}
        {filtered ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9"
            onClick={() =>
              update({
                category: null,
                artist: null,
                album: null,
                lang: null,
                fav: null,
                sort: null,
              })
            }
          >
            <XIcon aria-hidden />
            {t("filters.clear")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
