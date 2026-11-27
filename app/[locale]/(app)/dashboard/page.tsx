import type { Metadata } from "next";
import { SparklesIcon } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { EmptyState, Alert } from "@/components/ui/states";
import { Link } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { getMyProfile } from "@/lib/profile/queries";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/dashboard">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "dashboard" });
  return { title: t("title") };
}

const NOTICES = {
  confirmed: "auth.notices.confirmed",
  passwordUpdated: "auth.notices.passwordUpdated",
} as const;

export default async function DashboardPage({
  params,
  searchParams,
}: PageProps<"/[locale]/dashboard">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const query = await searchParams;
  const t = await getTranslations();
  const user = await requireUser(locale as AppLocale);
  const [profile, workspaces] = await Promise.all([
    getMyProfile(user.id),
    getMyWorkspaces(user.id),
  ]);
  const active = await resolveActiveWorkspace(workspaces);
  const workspaceName =
    active?.type === "personal" ? t("workspace.personal") : (active?.name ?? "");
  const notice =
    typeof query.notice === "string" ? NOTICES[query.notice as keyof typeof NOTICES] : undefined;

  return (
    <div className="grid gap-6">
      {notice ? <Alert variant="success">{t(notice)}</Alert> : null}
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold sm:text-3xl" data-testid="dashboard-heading">
          {t("dashboard.greeting", { name: profile?.displayName || user.email })}
        </h1>
        <p className="text-text-secondary">
          {t("dashboard.currentWorkspace", { workspace: workspaceName })}
        </p>
      </div>
      <EmptyState
        icon={SparklesIcon}
        title={t("dashboard.emptyTitle")}
        description={t("dashboard.emptyBody")}
        action={
          <Link href="/settings" className={buttonVariants()}>
            {t("dashboard.emptyAction")}
          </Link>
        }
      />
    </div>
  );
}
