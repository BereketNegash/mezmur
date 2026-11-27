import type { Metadata } from "next";
import { MailCheckIcon } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { EmailOnlyForm } from "@/components/auth/email-only-form";
import { Link } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { emailSchema } from "@/lib/validation/auth";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/verify">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "auth.verify" });
  return { title: t("title"), robots: { index: false } };
}

export default async function VerifyPage({ params, searchParams }: PageProps<"/[locale]/verify">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const query = await searchParams;
  const t = await getTranslations("auth.verify");
  const email = emailSchema.safeParse(query.email);

  return (
    <div className="grid gap-5 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent-text">
        <MailCheckIcon aria-hidden className="size-6" />
      </span>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="text-text-secondary">
        {email.success ? t("body", { email: email.data }) : t("bodyNoEmail")}
      </p>
      {email.success ? (
        <EmailOnlyForm
          kind="resend"
          submitLabel={t("resend")}
          defaultEmail={email.data}
          hideEmailField
        />
      ) : null}
      <Link
        href="/login"
        className="text-sm font-medium text-accent-text underline-offset-4 hover:underline"
      >
        {t("backToLogin")}
      </Link>
    </div>
  );
}
