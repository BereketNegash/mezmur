import { randomUUID } from "node:crypto";

import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { SongEditor } from "@/components/songs/editor/song-editor";
import { redirect } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { canEditIn, getCatalogOptions } from "@/lib/songs/queries";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/songs/new">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "editor" });
  return { title: t("newTitle"), robots: { index: false } };
}

export default async function NewSongPage({
  params,
  searchParams,
}: PageProps<"/[locale]/songs/new">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const user = await requireUser(locale as AppLocale);
  const t = await getTranslations("workspace");
  const requested = (await searchParams).workspace;
  const workspaces = await getMyWorkspaces(user.id);
  const active = await resolveActiveWorkspace(workspaces);

  // Only a workspace where the user may edit songs (never trust the query string alone).
  const target =
    workspaces.find((w) => w.id === requested && canEditIn(w)) ??
    (canEditIn(active) ? active : null) ??
    workspaces.find((w) => w.type === "personal");
  if (!target) redirect({ href: "/library", locale: locale as AppLocale });
  const workspace = target!;

  const catalog = await getCatalogOptions(workspace.id);
  return (
    <SongEditor
      isNew
      workspaceName={workspace.type === "personal" ? t("personal") : workspace.name}
      catalog={catalog}
      initial={{
        id: randomUUID(),
        organizationId: workspace.id,
        titleAm: "",
        titleEn: "",
        transliteration: "",
        language: "am",
        key: "",
        tempo: null,
        categoryId: null,
        albumId: null,
        artistIds: [],
        rightsStatus: "unknown",
        copyrightOwner: "",
        licenseReference: "",
        sourceNote: "",
        sections: [],
        arrangement: [],
      }}
    />
  );
}
