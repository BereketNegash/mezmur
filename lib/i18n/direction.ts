import type { AppLocale } from "@/i18n/routing";

/**
 * Text direction per locale. Amharic (Ge'ez script) is left-to-right — never apply RTL
 * to it. The layout reads this so a future RTL language (e.g. Arabic) only needs an
 * entry here.
 */
const DIRECTIONS: Record<AppLocale, "ltr" | "rtl"> = {
  am: "ltr",
  en: "ltr",
};

export function localeDirection(locale: AppLocale): "ltr" | "rtl" {
  return DIRECTIONS[locale];
}
