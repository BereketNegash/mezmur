import { getTranslations } from "next-intl/server";

import { Alert } from "@/components/ui/states";
import { isSupabaseConfigured } from "@/lib/env/public";

/**
 * Shown when the Supabase environment variables are missing, so the app explains what's
 * wrong instead of failing on the first sign-in (Spec §0: clear "not configured" state).
 */
export async function NotConfiguredNotice({ className }: { className?: string }) {
  if (isSupabaseConfigured()) return null;
  const t = await getTranslations("common.errors");
  return (
    <Alert variant="danger" className={className} data-testid="not-configured">
      <p className="font-medium">{t("notConfigured")}</p>
      {process.env.NODE_ENV !== "production" ? (
        <p className="mt-1 text-text-secondary">{t("notConfiguredHint")}</p>
      ) : null}
    </Alert>
  );
}
