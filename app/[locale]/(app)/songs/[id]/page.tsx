import type { Metadata } from "next";
import { ChevronLeftIcon } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { SongReader } from "@/components/songs/song-reader";
import { Link } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth/session";
import { canEditIn, getSongDetail } from "@/lib/songs/queries";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/songs/[id]">): Promise<Metadata> {
  const { id } = await params;
  const song = await getSongDetail(id, null).catch(() => null);
  return { title: song?.titleAm, robots: { index: false } };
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
