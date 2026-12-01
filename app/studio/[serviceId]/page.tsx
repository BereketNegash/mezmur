import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";

import { Studio } from "@/components/studio/studio";
import { getCurrentUser } from "@/lib/auth/session";
import { canEditIn } from "@/lib/songs/queries";
import { loadServiceForStudio } from "@/lib/studio/service";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

/**
 * Worship Studio. `/studio/quick` is an ad-hoc set kept in this browser for the active
 * workspace; `/studio/<service id>` presents a planned service of the service's church.
 */
export default async function StudioPage({
  params,
  searchParams,
}: PageProps<"/studio/[serviceId]">) {
  const { serviceId } = await params;
  const isQuick = serviceId === "quick";
  if (!isQuick && !z.uuid().safeParse(serviceId).success) notFound();

  const user = await getCurrentUser();
  if (!user) redirect(`/${await getLocale()}/login?next=/studio/${serviceId}`);
  const t = await getTranslations("workspace");

  if (!isQuick) {
    const service = await loadServiceForStudio(serviceId, user.id);
    if (!service) notFound();
    const org = service.organization;
    return (
      <Studio
        workspace={{
          id: org.id,
          name: org.type === "personal" ? t("personal") : org.name,
          logoText: org.type === "church" ? org.name : "",
          canEdit: service.canEdit,
        }}
        service={{
          id: service.id,
          title: service.title,
          updatedAt: service.updatedAt,
          entries: service.entries,
        }}
        addSongId={null}
      />
    );
  }

  const workspaces = await getMyWorkspaces(user.id);
  const active = await resolveActiveWorkspace(workspaces);
  if (!active) notFound();
  const add = z.uuid().safeParse((await searchParams).add);
  return (
    <Studio
      workspace={{
        id: active.id,
        name: active.type === "personal" ? t("personal") : active.name,
        logoText: active.type === "church" ? active.name : "",
        canEdit: canEditIn(active),
      }}
      service={null}
      addSongId={add.success ? add.data : null}
    />
  );
}
