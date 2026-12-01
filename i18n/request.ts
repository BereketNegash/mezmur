import { cookies } from "next/headers";
import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";

import { routing } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  // Routes outside /[locale] (the studio and the audience display) use the saved choice.
  const requested = (await requestLocale) ?? (await cookies()).get("NEXT_LOCALE")?.value;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
    timeZone: "Africa/Addis_Ababa",
  };
});
