import { getTranslations } from "next-intl/server";

import { OfflineDisplay } from "@/components/offline/offline-display";

/** Offline display shell: cached by "Download for offline", works with no network. */
export default async function OfflineDisplayPage() {
  const t = await getTranslations("display");
  return <OfflineDisplay labels={{ waiting: t("waiting"), fullscreenHint: t("fullscreenHint") }} />;
}
