import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { SongEditor } from "@/components/songs/editor/song-editor";
import { redirect } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { canEditIn, getCatalogOptions, getSongDetail } from "@/lib/songs/queries";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/songs/[id]/edit">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "editor" });
  return { title: t("editTitle"), robots: { index: false } };
}

export default async function EditSongPage({ params }: PageProps<"/[locale]/songs/[id]/edit">) {
  const { locale, id } = await params;
  setRequestLocale(locale as AppLocale);
  const user = await requireUser(locale as AppLocale);
  const t = await getTranslations("workspace");
  const workspaces = await getMyWorkspaces(user.id);
  const active = await resolveActiveWorkspace(workspaces);
  const song = await getSongDetail(id, active?.id ?? null);
  if (!song) notFound();

  const owner = workspaces.find((w) => w.id === song.organizationId);
  if (!owner || !canEditIn(owner)) redirect({ href: `/songs/${id}`, locale: locale as AppLocale });

  const catalog = await getCatalogOptions(owner!.id);
  return (
    <SongEditor
      isNew={false}
      workspaceName={owner!.type === "personal" ? t("personal") : owner!.name}
      catalog={catalog}
      initial={{
        id: song.id,
        organizationId: owner!.id,
        titleAm: song.titleAm,
        titleEn: song.titleEn,
        transliteration: song.transliteration,
        language: song.language,
        key: song.key,
        tempo: song.tempo,
        categoryId: song.categoryId,
        albumId: song.albumId,
        artistIds: song.artists.map((a) => a.id),
        rightsStatus: song.rightsStatus,
        copyrightOwner: song.copyrightOwner,
        licenseReference: song.licenseReference,
        sourceNote: song.sourceNote,
        sections: song.sections,
        arrangement: song.arrangement,
      }}
    />
  );
}
