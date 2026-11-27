import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { AuthHeading } from "@/components/auth/auth-heading";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { buttonVariants } from "@/components/ui/button";
import { Alert } from "@/components/ui/states";
import { Link } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth/session";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/reset-password">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "auth.reset" });
  return { title: t("title"), robots: { index: false } };
}

// Reached from the recovery email via /auth/confirm, which signs the user in first.
export default async function ResetPasswordPage({ params }: PageProps<"/[locale]/reset-password">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const t = await getTranslations("auth.reset");
  const user = await getCurrentUser();

  return (
    <>
      <AuthHeading title={t("title")} />
      {user ? (
        <ResetPasswordForm />
      ) : (
        <div className="grid gap-4">
          <Alert>{t("noSession")}</Alert>
          <Link href="/forgot-password" className={buttonVariants({ variant: "secondary" })}>
            {t("requestNew")}
          </Link>
        </div>
      )}
    </>
  );
}
