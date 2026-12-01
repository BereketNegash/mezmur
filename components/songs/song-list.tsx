import { HeartIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import type { SongListItem } from "@/lib/songs/queries";

export async function SongList({ songs }: { songs: SongListItem[] }) {
  const t = await getTranslations("library");
  return (
    <ul
      className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface-elevated"
      data-testid="song-results"
    >
      {songs.map((song) => (
        <li key={song.id}>
          <Link
            href={`/songs/${song.id}`}
            className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover"
          >
            <div className="grid min-w-0 flex-1 gap-0.5">
              <span className="flex flex-wrap items-center gap-2">
                <span lang={song.language === "en" ? "en" : "am"} className="font-medium">
                  {song.title_am}
                </span>
                {song.match_kind === "fuzzy" ? (
                  <Badge variant="warning">{t("closeMatch")}</Badge>
                ) : null}
              </span>
              {song.title_en || song.artist_names ? (
                <span className="truncate text-sm text-text-secondary">
                  {[song.title_en, song.artist_names].filter(Boolean).join(" · ")}
                </span>
              ) : null}
              {song.matched_line || song.first_line ? (
                <span className="truncate text-sm text-text-muted" data-testid="result-line">
                  {song.matched_line || song.first_line}
                </span>
              ) : null}
            </div>
            {song.is_favorite ? (
              <HeartIcon
                aria-label={t("favorite")}
                className="mt-1 size-4 shrink-0 fill-current text-accent-text"
              />
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
