import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ChurchForm } from "@/components/church/church-form";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { createChurchAction } from "@/lib/churches/actions";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/church/new">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "church" });
  return { title: t("newTitle") };
}

export default async function NewChurchPage({ params }: PageProps<"/[locale]/church/new">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  await requireUser(locale as AppLocale);
  const t = await getTranslations("church");
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold sm:text-3xl">{t("newTitle")}</h1>
        <p className="max-w-2xl text-text-secondary">{t("newDescription")}</p>
      </div>
      <ChurchForm action={createChurchAction} />
    </div>
  );
}
