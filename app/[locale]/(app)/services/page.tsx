import { CalendarDaysIcon, PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ServiceList } from "@/components/services/service-list";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { Link } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { canPlanServices, listServices } from "@/lib/services/queries";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/services">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "services" });
  return { title: t("title") };
}

/** Services of the active workspace: upcoming first, then past. */
export default async function ServicesPage({ params }: PageProps<"/[locale]/services">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const t = await getTranslations();
  const user = await requireUser(locale as AppLocale);
  const active = await resolveActiveWorkspace(await getMyWorkspaces(user.id));
  const services = active ? await listServices(active.id) : [];
  const canPlan = canPlanServices(active?.role);
  // Dates are calendar days; "today" uses the server's date (Decision: no per-church time zone yet).
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = services
    .filter((s) => !s.date || s.date >= today)
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
  const past = services.filter((s) => s.date && s.date < today);

  const newButton = canPlan ? (
    <Link href="/services/new" className={buttonVariants()} data-testid="new-service">
      <PlusIcon aria-hidden />
      {t("services.new")}
    </Link>
  ) : null;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold sm:text-3xl">{t("services.title")}</h1>
        {services.length ? newButton : null}
      </div>
      {services.length === 0 ? (
        <EmptyState
          icon={CalendarDaysIcon}
          title={t("services.empty")}
          description={canPlan ? t("services.emptyBody") : t("services.emptyReadOnly")}
          action={newButton}
        />
      ) : (
        <>
          {upcoming.length ? (
            <ServiceList heading={t("services.upcoming")} services={upcoming} canPlan={canPlan} />
          ) : null}
          {past.length ? (
            <ServiceList heading={t("services.past")} services={past} canPlan={canPlan} />
          ) : null}
        </>
      )}
    </div>
  );
}
