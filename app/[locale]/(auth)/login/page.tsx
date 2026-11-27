import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { AuthHeading } from "@/components/auth/auth-heading";
import { LoginForm } from "@/components/auth/login-form";
import { Alert } from "@/components/ui/states";
import { Link } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { safeRedirectPath } from "@/lib/http/safe-redirect";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/login">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "auth.login" });
  return { title: t("title"), robots: { index: false } };
}

const NOTICES = { signedOut: "notices.signedOut", confirmed: "notices.confirmed" } as const;

export default async function LoginPage({ params, searchParams }: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const query = await searchParams;
  const t = await getTranslations("auth");

  const next = safeRedirectPath(query.next, "");
  const notice =
    typeof query.notice === "string" ? NOTICES[query.notice as keyof typeof NOTICES] : undefined;
  const initialError = query.error === "linkInvalid" ? "auth.errors.linkInvalid" : undefined;

  return (
    <>
      <AuthHeading title={t("login.title")} subtitle={t("login.subtitle")} />
      {notice ? (
        <Alert variant="success" className="mb-4">
          {t(notice)}
        </Alert>
      ) : null}
      <LoginForm next={next || undefined} initialError={initialError} />
      <p className="mt-6 text-center text-sm text-text-secondary">
        {t("login.noAccount")}{" "}
        <Link
          href="/register"
          className="font-medium text-accent-text underline-offset-4 hover:underline"
        >
          {t("login.registerLink")}
        </Link>
      </p>
    </>
  );
}
