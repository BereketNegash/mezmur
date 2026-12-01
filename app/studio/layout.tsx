import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import type { ReactNode } from "react";

import { Toaster } from "@/components/ui/toaster";
import { isAppLocale } from "@/i18n/routing";
import { fontVariables } from "@/lib/fonts";
import { localeDirection } from "@/lib/i18n/direction";
import { RegisterServiceWorker } from "@/components/pwa/register-service-worker";

export const metadata: Metadata = {
  title: "Mezmur — Worship Studio",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0b1020", colorScheme: "dark" };

/** Operator window: no locale prefix in the URL; the language comes from the saved preference. */
export default async function StudioLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      dir={isAppLocale(locale) ? localeDirection(locale) : "ltr"}
      className={fontVariables}
    >
      <body className="h-dvh overflow-hidden">
        <NextIntlClientProvider>
          {children}
          <Toaster />
        </NextIntlClientProvider>
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
