import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ChurchTabs } from "@/components/church/church-tabs";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { getChurchBySlug } from "@/lib/churches/queries";

export default async function ChurchLayout({
  children,
  params,
}: LayoutProps<"/[locale]/church/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale as AppLocale);
  const user = await requireUser(locale as AppLocale);
  const church = await getChurchBySlug(slug, user.id);
  if (!church) notFound();
  const t = await getTranslations("church");
  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <h1 lang="am" className="text-2xl font-semibold sm:text-3xl" data-testid="church-name">
          {church.name}
        </h1>
        <ChurchTabs
          slug={slug}
          labels={{
            label: t("tabs.label"),
            members: t("tabs.members"),
            settings: t("tabs.settings"),
          }}
        />
      </div>
      {children}
    </div>
  );
}
