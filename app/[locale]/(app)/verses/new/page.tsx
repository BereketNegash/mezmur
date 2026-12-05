import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { VerseListEditor } from "@/components/verses/verse-list-editor";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { getSlideLooks } from "@/lib/media/queries";
import { canEditVerses } from "@/lib/verses/queries";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/verses/new">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "verses" });
  return { title: t("newTitle"), robots: { index: false } };
}

/** A new verse list for the active workspace. Nothing is stored until it has a title. */
export default async function NewVerseListPage({ params }: PageProps<"/[locale]/verses/new">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const user = await requireUser(locale as AppLocale);
  const active = await resolveActiveWorkspace(await getMyWorkspaces(user.id));
  if (!active || !canEditVerses(active.role)) redirect(`/${locale}/verses`);
  const t = await getTranslations("verses");

  return (
    <>
      <h1 className="sr-only">{t("newTitle")}</h1>
      <VerseListEditor
        initial={{
          id: crypto.randomUUID(),
          organizationId: active.id,
          title: "",
          slideMode: "auto",
          versesPerSlide: 2,
          items: [],
        }}
        initialUpdatedAt={null}
        canEdit
        looks={await getSlideLooks(active.id)}
      />
    </>
  );
}
