import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";

import { Studio } from "@/components/studio/studio";
import { getCurrentUser } from "@/lib/auth/session";
import { canEditIn } from "@/lib/songs/queries";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

/**
 * Worship Studio. Until the service planner exists (M3) the only service is "quick": an
 * ad-hoc set of songs kept in this browser for the active workspace.
 */
export default async function StudioPage({
  params,
  searchParams,
}: PageProps<"/studio/[serviceId]">) {
  const { serviceId } = await params;
  if (serviceId !== "quick") notFound();

  const user = await getCurrentUser();
  if (!user) redirect(`/${await getLocale()}/login?next=/studio/quick`);
  const workspaces = await getMyWorkspaces(user.id);
  const active = await resolveActiveWorkspace(workspaces);
  if (!active) notFound();

  const t = await getTranslations("workspace");
  const add = z.uuid().safeParse((await searchParams).add);
  return (
    <Studio
      workspace={{
        id: active.id,
        name: active.type === "personal" ? t("personal") : active.name,
        logoText: active.type === "church" ? active.name : "",
        canEdit: canEditIn(active),
      }}
      addSongId={add.success ? add.data : null}
    />
  );
}
