import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ProfileForm } from "@/components/layout/profile-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isAppLocale, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { getMyProfile } from "@/lib/profile/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/settings">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "settings" });
  return { title: t("title") };
}

export default async function SettingsPage({ params }: PageProps<"/[locale]/settings">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const t = await getTranslations("settings");
  const user = await requireUser(locale as AppLocale);
  const profile = await getMyProfile(user.id);
  const preferred = isAppLocale(profile?.preferredLocale)
    ? profile.preferredLocale
    : (locale as AppLocale);

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold sm:text-3xl">{t("title")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("profileTitle")}</CardTitle>
          <CardDescription>{t("profileDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm
            displayName={profile?.displayName ?? ""}
            email={user.email}
            preferredLocale={preferred}
          />
        </CardContent>
      </Card>
    </div>
  );
}
