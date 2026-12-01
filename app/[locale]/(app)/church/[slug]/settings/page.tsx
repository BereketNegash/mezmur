import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ChurchBranding } from "@/components/church/church-branding";
import { ChurchForm } from "@/components/church/church-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { updateChurchAction } from "@/lib/churches/actions";
import { getChurchBySlug } from "@/lib/churches/queries";
import { getStudioMedia } from "@/lib/media/queries";

export default async function ChurchSettingsPage({
  params,
}: PageProps<"/[locale]/church/[slug]/settings">) {
  const { locale, slug } = await params;
  setRequestLocale(locale as AppLocale);
  const user = await requireUser(locale as AppLocale);
  const church = await getChurchBySlug(slug, user.id);
  if (!church) notFound();
  const t = await getTranslations("church.settings");
  const canEdit = church.myRole === "owner" || church.myRole === "admin";
  const media = await getStudioMedia(church.id);
  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
          {!canEdit ? <CardDescription>{t("readOnly")}</CardDescription> : null}
        </CardHeader>
        <CardContent>
          <ChurchForm
            action={updateChurchAction.bind(null, church.id)}
            readOnly={!canEdit}
            initial={{
              name: church.name,
              city: church.city ?? "",
              country: church.country ?? "",
              defaultLocale: church.defaultLocale,
              description: church.description ?? "",
            }}
          />
        </CardContent>
      </Card>
      <ChurchBranding
        organizationId={church.id}
        logoUrl={media.logoUrl}
        themes={media.themes.map(({ id, name }) => ({ id, name }))}
        defaultThemeId={media.defaultThemeId}
        canEdit={canEdit}
        maxImageBytes={media.limits.imageBytes}
      />
    </div>
  );
}
