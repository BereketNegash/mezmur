import { BookOpenTextIcon, PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { VerseLists } from "@/components/verses/verse-lists";
import { Link } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { canEditVerses, listVerseLists } from "@/lib/verses/queries";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/verses">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "verses" });
  return { title: t("title"), robots: { index: false } };
}

/** Sermon verse lists of the active workspace, most recently changed first. */
export default async function VersesPage({ params }: PageProps<"/[locale]/verses">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const t = await getTranslations("verses");
  const user = await requireUser(locale as AppLocale);
  const active = await resolveActiveWorkspace(await getMyWorkspaces(user.id));
  const lists = active ? await listVerseLists(active.id) : [];
  const canEdit = canEditVerses(active?.role);

  const newButton = canEdit ? (
    <Link href="/verses/new" className={buttonVariants()} data-testid="new-verse-list">
      <PlusIcon aria-hidden />
      {t("new")}
    </Link>
  ) : null;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold sm:text-3xl">{t("title")}</h1>
          <p className="max-w-2xl text-sm text-text-secondary">{t("intro")}</p>
        </div>
        {lists.length ? newButton : null}
      </div>
      {lists.length === 0 ? (
        <EmptyState
          icon={BookOpenTextIcon}
          title={t("empty")}
          description={canEdit ? t("emptyBody") : t("emptyReadOnly")}
          action={newButton}
        />
      ) : (
        <VerseLists lists={lists} canEdit={canEdit} />
      )}
    </div>
  );
}
