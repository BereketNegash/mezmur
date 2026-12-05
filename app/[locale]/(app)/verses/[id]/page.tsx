import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { z } from "zod";

import { VerseListEditor } from "@/components/verses/verse-list-editor";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { getSlideLooks } from "@/lib/media/queries";
import { canEditVerses, getVerseList } from "@/lib/verses/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/verses/[id]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "verses" });
  return { title: t("editTitle"), robots: { index: false } };
}

export default async function VerseListPage({ params }: PageProps<"/[locale]/verses/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as AppLocale);
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await requireUser(locale as AppLocale);
  const list = await getVerseList(id, user.id);
  if (!list) notFound();
  const t = await getTranslations("verses");
  const { updatedAt, myRole, ...initial } = list;

  return (
    <>
      <h1 className="sr-only">{t("editTitle")}</h1>
      <VerseListEditor
        initial={initial}
        initialUpdatedAt={updatedAt}
        canEdit={canEditVerses(myRole)}
        looks={await getSlideLooks(initial.organizationId)}
      />
    </>
  );
}
