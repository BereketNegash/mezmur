import NextLink from "next/link";
import { getTranslations } from "next-intl/server";

import { Brand } from "@/components/layout/brand";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

const linkClass = "text-sm text-text-secondary transition-colors hover:text-text-primary";

/** Footer of the public site. Every link goes to a page that exists. */
export async function SiteFooter() {
  const t = await getTranslations("home");
  const common = await getTranslations("common");
  return (
    <footer data-theme="dark" className="border-t border-white/6 bg-surface-sunken">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="col-span-2 grid content-start gap-3 md:col-span-1">
          <Link href="/" aria-label="Mezmur" className="w-fit">
            <Brand />
          </Link>
          <p className="max-w-xs text-sm text-text-muted">{t("footer.tagline")}</p>
        </div>
        <nav aria-label={t("footer.product")} className="grid content-start gap-2.5">
          <h2 className="text-xs font-semibold tracking-wider text-text-muted uppercase">
            {t("footer.product")}
          </h2>
          <Link href="/library" className={linkClass}>
            {t("nav.songs")}
          </Link>
          <NextLink href="/studio/quick" className={linkClass}>
            {t("demo.studio")}
          </NextLink>
          <a href="#features" className={linkClass}>
            {t("nav.features")}
          </a>
          <a href="#faq" className={linkClass}>
            {t("nav.faq")}
          </a>
        </nav>
        <nav aria-label={t("footer.account")} className="grid content-start gap-2.5">
          <h2 className="text-xs font-semibold tracking-wider text-text-muted uppercase">
            {t("footer.account")}
          </h2>
          <Link href="/register" className={linkClass}>
            {t("cta.register")}
          </Link>
          <Link href="/login" className={linkClass}>
            {t("nav.signIn")}
          </Link>
        </nav>
        <nav aria-label={t("footer.language")} className="grid content-start gap-2.5">
          <h2 className="text-xs font-semibold tracking-wider text-text-muted uppercase">
            {t("footer.language")}
          </h2>
          {routing.locales.map((l) => (
            <NextLink key={l} href={`/${l}`} hrefLang={l} lang={l} className={linkClass}>
              {common(`languages.${l}`)}
            </NextLink>
          ))}
        </nav>
      </div>
      <div className="border-t border-white/6">
        <p className="mx-auto w-full max-w-6xl px-4 py-6 text-xs text-text-muted sm:px-6">
          {t("footer.copyright", { year: new Date().getFullYear() })} · mezmur23.com
        </p>
      </div>
    </footer>
  );
}
