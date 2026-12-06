import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { z } from "zod";

import { Planner } from "@/components/services/planner";
import { listThemes } from "@/lib/media/queries";
import { listVerseLists } from "@/lib/verses/queries";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { canPlanServices, getService } from "@/lib/services/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/services/[id]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "planner" });
  return { title: t("editTitle") };
}

export default async function ServicePage({ params }: PageProps<"/[locale]/services/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as AppLocale);
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await requireUser(locale as AppLocale);
  const service = await getService(id, user.id);
  if (!service) notFound();
  const t = await getTranslations("planner");

  return (
    <>
      <h1 className="sr-only">{t("editTitle")}</h1>
      <Planner
        initial={{
          id: service.id,
          organizationId: service.organizationId,
          title: service.title,
          date: service.date,
          notes: service.notes,
          status: service.status,
          items: service.items,
        }}
        initialUpdatedAt={service.updatedAt}
        initialSongs={service.songs}
        canEdit={canPlanServices(service.myRole)}
        themes={(await listThemes(service.organizationId)).map(({ id, name }) => ({ id, name }))}
        verseLists={await listVerseLists(service.organizationId)}
      />
    </>
  );
}
