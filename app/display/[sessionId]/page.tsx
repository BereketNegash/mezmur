import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { DisplayClient } from "@/components/display/display-client";

export default async function DisplayPage({ params }: PageProps<"/display/[sessionId]">) {
  const { sessionId } = await params;
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(sessionId)) notFound();
  const t = await getTranslations("display");
  return (
    <DisplayClient
      session={sessionId}
      labels={{ waiting: t("waiting"), fullscreenHint: t("fullscreenHint") }}
    />
  );
}
