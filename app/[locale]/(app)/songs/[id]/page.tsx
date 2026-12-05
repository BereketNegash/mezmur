import type { Metadata } from "next";
import { ChevronLeftIcon } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { SongReader } from "@/components/songs/song-reader";
import { Link } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth/session";
import { describeLines, localeAlternates } from "@/lib/seo";
import { canEditIn, getSongDetail } from "@/lib/songs/queries";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/songs/[id]">): Promise<Metadata> {
  const { locale, id } = await params;
  const song = await getSongDetail(id, null).catch(() => null);
  if (!song) return { robots: { index: false } };
  // Only public songs can be found by search engines (visitors without an account only ever
  // see approved public songs). Private church songs and demo placeholders stay out.
  const isDemo = song.organizationId === null && song.sourceNote.startsWith("DEMO DATA");
  if (song.visibility !== "public" || isDemo)
    return { title: song.titleAm, robots: { index: false } };

  const t = await getTranslations({ locale: locale as AppLocale, namespace: "song" });
  const artist = song.artists[0]?.name;
  const title = artist
    ? t("metaTitleArtist", { title: song.titleAm, artist })
    : t("metaTitle", { title: song.titleAm });
  const description = describeLines(
    [song.titleEn, ...(song.sections[0]?.lyrics.split("\n").slice(0, 3) ?? [])].filter(Boolean),
  );
  return {
    title,
    description,
    alternates: localeAlternates(locale as AppLocale, `/songs/${song.id}`),
    openGraph: { type: "article", title, description },
  };
}

export default async function SongPage({ params }: PageProps<"/[locale]/songs/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as AppLocale);
  // Guests may read public songs (RLS returns nothing else to them).
  const user = await getCurrentUser();
  const t = await getTranslations("song");
  const workspaces = user ? await getMyWorkspaces(user.id) : [];
  const active = user ? await resolveActiveWorkspace(workspaces) : null;
  const song = await getSongDetail(id, active?.id ?? null);
  if (!song) notFound();

  const owner = workspaces.find((w) => w.id === song.organizationId);
  const isDemo = song.organizationId === null && song.sourceNote.startsWith("DEMO DATA");

  return (
    <div className="mx-auto grid max-w-3xl gap-4">
      <Link
        href="/library"
        className="inline-flex w-fit items-center gap-1 text-sm text-text-secondary hover:text-text-primary"
      >
        <ChevronLeftIcon aria-hidden className="size-4" />
        {t("backToLibrary")}
      </Link>
      <SongReader song={song} canEdit={canEditIn(owner)} isDemo={isDemo} signedIn={Boolean(user)} />
    </div>
  );
}
