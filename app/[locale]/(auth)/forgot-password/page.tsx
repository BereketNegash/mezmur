import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { AuthHeading } from "@/components/auth/auth-heading";
import { EmailOnlyForm } from "@/components/auth/email-only-form";
import { Link } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/forgot-password">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "auth.forgot" });
  return { title: t("title"), robots: { index: false } };
}

export default async function ForgotPasswordPage({
  params,
}: PageProps<"/[locale]/forgot-password">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const t = await getTranslations("auth.forgot");
  return (
    <>
      <AuthHeading title={t("title")} subtitle={t("body")} />
      <EmailOnlyForm kind="forgot" submitLabel={t("submit")} />
      <p className="mt-6 text-center text-sm">
        <Link
          href="/login"
          className="font-medium text-accent-text underline-offset-4 hover:underline"
        >
          {t("backToLogin")}
        </Link>
      </p>
    </>
  );
}
