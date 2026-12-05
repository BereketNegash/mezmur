import NextLink from "next/link";
import { getTranslations } from "next-intl/server";

import { Brand } from "@/components/layout/brand";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const navLink =
  "rounded-md px-3 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-white/5 hover:text-text-primary";

/** Top bar of the public site: dark and translucent, it stays visible while scrolling. */
export async function SiteHeader() {
  const t = await getTranslations("home.nav");
  return (
    <header
      data-theme="dark"
      className="sticky top-0 z-(--z-sticky) border-b border-white/6 bg-[#0b1020]/75 backdrop-blur-md supports-[backdrop-filter]:bg-[#0b1020]/60"
    >
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-4 sm:px-6">
        <Link href="/" aria-label="Mezmur" className="me-2 shrink-0">
          <Brand className="[&>span:last-child]:hidden sm:[&>span:last-child]:inline" />
        </Link>
        <nav aria-label={t("label")} className="hidden items-center md:flex">
          <Link href="/library" className={navLink}>
            {t("songs")}
          </Link>
          <NextLink href="/studio/quick" className={navLink}>
            {t("studio")}
          </NextLink>
          <a href="#features" className={navLink}>
            {t("features")}
          </a>
          <a href="#faq" className={navLink}>
            {t("faq")}
          </a>
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <LanguageSwitcher compact />
          <Link
            href="/login"
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "hidden sm:inline-flex",
            )}
          >
            {t("signIn")}
          </Link>
          <Link href="/register" className={buttonVariants({ size: "sm" })}>
            {t("register")}
          </Link>
        </div>
      </div>
    </header>
  );
}
