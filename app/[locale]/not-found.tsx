import { getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("errorsPage");
  return (
    <main id="main" className="flex min-h-dvh items-center justify-center p-6">
      <div className="grid max-w-md gap-3 text-center">
        <p className="text-5xl font-semibold text-accent-text">404</p>
        <h1 className="text-2xl font-semibold">{t("notFoundTitle")}</h1>
        <p className="text-text-secondary">{t("notFoundBody")}</p>
        <div className="mt-2">
          <Link href="/" className={buttonVariants({ variant: "secondary" })}>
            {t("backHome")}
          </Link>
        </div>
      </div>
    </main>
  );
}
