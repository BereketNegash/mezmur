import { LibraryIcon, MonitorPlayIcon } from "lucide-react";
import NextLink from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

import { Brand } from "./brand";
import { LanguageSwitcher } from "./language-switcher";

/** Top bar for visitors without an account: the song library and the studio are open. */
export async function GuestShell({ children }: { children: ReactNode }) {
  const t = await getTranslations();
  return (
    <div className="flex min-h-dvh flex-col" data-testid="guest-shell">
      <header className="sticky top-0 z-(--z-sticky) border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-3 sm:px-6">
          <Link href="/" aria-label={t("nav.dashboard")} className="me-2">
            <Brand className="[&>span:last-child]:hidden sm:[&>span:last-child]:inline" />
          </Link>
          <nav aria-label={t("nav.mainNavigation")} className="flex items-center gap-1">
            <Link href="/library" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              <LibraryIcon aria-hidden />
              <span className="hidden sm:inline">{t("guest.songs")}</span>
            </Link>
            <NextLink
              href="/studio/quick"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
              data-testid="nav-studio"
            >
              <MonitorPlayIcon aria-hidden />
              <span className="hidden sm:inline">{t("nav.studio")}</span>
            </NextLink>
          </nav>
          <div className="ms-auto flex items-center gap-1">
            <LanguageSwitcher />
            <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              {t("guest.signIn")}
            </Link>
            <Link
              href="/register"
              className={buttonVariants({ size: "sm" })}
              data-testid="guest-register"
            >
              {t("guest.register")}
            </Link>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
