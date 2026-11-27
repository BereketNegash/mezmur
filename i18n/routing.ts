import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  // Keep in sync with the `public.app_locale` domain in the database.
  locales: ["am", "en"],
  defaultLocale: "am",
  localePrefix: "always",
  localeCookie: {
    name: "NEXT_LOCALE",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  },
});

export type AppLocale = (typeof routing.locales)[number];

export function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === "string" && (routing.locales as readonly string[]).includes(value);
}
