import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Planner } from "@/components/services/planner";
import { listThemes } from "@/lib/media/queries";
import { listVerseLists } from "@/lib/verses/queries";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { canPlanServices } from "@/lib/services/queries";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/services/new">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "planner" });
  return { title: t("newTitle") };
}

/** A new service for the active workspace. Nothing is stored until it has a title. */
export default async function NewServicePage({ params }: PageProps<"/[locale]/services/new">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const user = await requireUser(locale as AppLocale);
  const active = await resolveActiveWorkspace(await getMyWorkspaces(user.id));
  if (!active || !canPlanServices(active.role)) redirect(`/${locale}/services`);
  const t = await getTranslations("planner");

  return (
    <>
      <h1 className="sr-only">{t("newTitle")}</h1>
      <Planner
        initial={{
          id: crypto.randomUUID(),
          organizationId: active.id,
          title: "",
          date: "",
          notes: "",
          status: "draft",
          items: [],
        }}
        initialUpdatedAt={null}
        initialSongs={{}}
        canEdit
        themes={(await listThemes(active.id)).map(({ id, name }) => ({ id, name }))}
        verseLists={await listVerseLists(active.id)}
      />
    </>
  );
}
