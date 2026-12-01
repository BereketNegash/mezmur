import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { SongImporter } from "@/components/songs/import/song-importer";
import { redirect } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { canEditIn, getCatalogOptions } from "@/lib/songs/queries";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/songs/import">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "import" });
  return { title: t("title"), robots: { index: false } };
}

/** Bulk import into a workspace where the user may add songs. */
export default async function ImportSongsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/songs/import">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const user = await requireUser(locale as AppLocale);
  const t = await getTranslations();
  const requested = (await searchParams).workspace;
  const workspaces = await getMyWorkspaces(user.id);
  const active = await resolveActiveWorkspace(workspaces);
  // Never trust the query string alone: only a workspace where the user may edit songs.
  const target =
    workspaces.find((w) => w.id === requested && canEditIn(w)) ??
    (canEditIn(active) ? active : null) ??
    workspaces.find((w) => w.type === "personal");
  if (!target) redirect({ href: "/library", locale: locale as AppLocale });
  const workspace = target!;
  const name = workspace.type === "personal" ? t("workspace.personal") : workspace.name;
  const { artists, albums } = await getCatalogOptions(workspace.id);

  return (
    <div className="grid gap-5">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold sm:text-3xl">{t("import.title")}</h1>
        <p className="max-w-3xl text-text-secondary">
          {t("import.description", { workspace: name })}
        </p>
      </div>
      <SongImporter workspace={{ id: workspace.id, name }} catalog={{ artists, albums }} />
    </div>
  );
}
