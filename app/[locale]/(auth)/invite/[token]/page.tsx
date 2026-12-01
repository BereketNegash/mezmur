import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { AcceptInvite } from "@/components/church/accept-invite";
import { AuthHeading } from "@/components/auth/auth-heading";
import { buttonVariants } from "@/components/ui/button";
import { Alert } from "@/components/ui/states";
import { Link } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/invite/[token]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "invite" });
  return { title: t("title"), robots: { index: false } };
}

export default async function InvitePage({ params }: PageProps<"/[locale]/invite/[token]">) {
  const { locale, token } = await params;
  setRequestLocale(locale as AppLocale);
  const t = await getTranslations();
  const supabase = await createClient();
  const { data } = await supabase.rpc("invite_preview", { p_token: token });
  const invite = data?.[0];
  const user = await getCurrentUser();
  const here = `/${locale}/invite/${token}`;

  if (!invite || invite.status !== "open") {
    const status = (invite?.status ?? "invalid") as "revoked" | "accepted" | "expired" | "invalid";
    return (
      <>
        <AuthHeading title={t("invite.title")} />
        <Alert>{t(`invite.status.${status}`)}</Alert>
      </>
    );
  }

  return (
    <div className="grid gap-5" data-testid="invite-page">
      <AuthHeading
        title={t("invite.title")}
        subtitle={t("invite.body", {
          church: invite.organization_name,
          role: t(`workspace.roles.${invite.role}`),
        })}
      />
      {user ? (
        <AcceptInvite token={token} church={invite.organization_name} />
      ) : (
        <div className="grid gap-3">
          <p className="text-sm text-text-secondary">
            {t("invite.signInPrompt", { email: invite.email })}
          </p>
          <Link
            href={`/login?next=${encodeURIComponent(here)}`}
            className={buttonVariants({ size: "lg" })}
          >
            {t("invite.signIn")}
          </Link>
          <Link href="/register" className={buttonVariants({ variant: "secondary", size: "lg" })}>
            {t("invite.register")}
          </Link>
        </div>
      )}
    </div>
  );
}
