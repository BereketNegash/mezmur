"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <ErrorState
      title={t("errorsPage.errorTitle")}
      description={t("errorsPage.errorBody")}
      action={<Button onClick={reset}>{t("common.retry")}</Button>}
    />
  );
}
