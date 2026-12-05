import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Toaster } from "@/components/ui/toaster";
import { routing } from "@/i18n/routing";
import { siteConfig } from "@/lib/config";
import { keywordList, ogImage, siteUrl } from "@/lib/seo";
import { fontVariables } from "@/lib/fonts";
import { localeDirection } from "@/lib/i18n/direction";
import { RegisterServiceWorker } from "@/components/pwa/register-service-worker";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "metadata" });
  const image = ogImage(locale, t("ogAlt"));
  const google = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
  const bing = process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION;
  // Defaults for every page; pages that should be found set their own canonical/hreflang
  // (lib/seo.ts → localeAlternates) and private pages opt out with robots: noindex.
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: t("title"), template: `%s · ${siteConfig.name}` },
    description: t("description"),
    applicationName: siteConfig.name,
    keywords: keywordList(t("keywords")),
    openGraph: { siteName: siteConfig.name, locale, type: "website", images: [image] },
    twitter: { card: "summary_large_image", images: [image] },
    formatDetection: { telephone: false, email: false, address: false },
    verification: {
      ...(google ? { google } : {}),
      ...(bing ? { other: { "msvalidate.01": bing } } : {}),
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#0b1020",
  colorScheme: "dark light",
};

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "common" });

  return (
    <html
      lang={locale}
      dir={localeDirection(locale)}
      className={fontVariables}
      suppressHydrationWarning
    >
      <body className="min-h-dvh">
        <a
          href="#main"
          className="sr-only z-(--z-tooltip) rounded-md bg-accent px-4 py-2 text-accent-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          {t("skipToContent")}
        </a>
        <NextIntlClientProvider>
          {children}
          <Toaster />
        </NextIntlClientProvider>
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
