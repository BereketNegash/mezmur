import { MonitorPlayIcon, SearchIcon } from "lucide-react";
import NextLink from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Brand } from "@/components/layout/brand";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";

// Minimal landing page for M0. The full marketing site (features, pricing, FAQ) is M5.
export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const t = await getTranslations("home");

  return (
    <div data-theme="light" className="flex min-h-dvh flex-col bg-surface text-text-primary">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Link href="/" aria-label="Mezmur">
          <Brand />
        </Link>
        <nav className="flex items-center gap-1">
          <LanguageSwitcher />
          <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            {t("ctaLogin")}
          </Link>
        </nav>
      </header>
      <main
        id="main"
        className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-16 sm:px-6"
      >
        <section className="grid max-w-3xl gap-6">
          <p className="text-sm font-medium tracking-wide text-gold">{t("eyebrow")}</p>
          <h1 className="text-4xl font-semibold sm:text-5xl">{t("heroTitle")}</h1>
          <p className="max-w-2xl text-lg text-text-secondary">{t("heroBody")}</p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/library"
              className={buttonVariants({ size: "lg" })}
              data-testid="home-browse"
            >
              <SearchIcon aria-hidden />
              {t("ctaBrowse")}
            </Link>
            <NextLink
              href="/studio/quick"
              className={buttonVariants({ variant: "secondary", size: "lg" })}
            >
              <MonitorPlayIcon aria-hidden />
              {t("ctaStudio")}
            </NextLink>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/register" className={buttonVariants({ variant: "outline", size: "lg" })}>
              {t("ctaRegister")}
            </Link>
            <Link href="/login" className={buttonVariants({ variant: "ghost", size: "lg" })}>
              {t("ctaLogin")}
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
