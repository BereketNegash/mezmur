import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";

import { Studio } from "@/components/studio/studio";
import { getCurrentUser } from "@/lib/auth/session";
import { canEditIn } from "@/lib/songs/queries";
import { getStudioMedia, type StudioMedia } from "@/lib/media/queries";
import { loadServiceForStudio } from "@/lib/studio/service";
import { getVerseList } from "@/lib/verses/queries";
import type { OrgRole } from "@/lib/workspaces/queries";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

/**
 * Worship Studio. `/studio/quick` is an ad-hoc set kept in this browser for the active
 * workspace; `/studio/<service id>` presents a planned service of the service's church.
 * `/studio/quick?verses=<list id>` adds a sermon verse list to the quick set of the list's
 * church.
 */
const GUEST_MEDIA: StudioMedia = {
  uploads: [],
  favorites: [],
  themes: [],
  defaultThemeId: null,
  logoUrl: null,
  usage: { used: 0, limit: 0 },
  limits: { imageBytes: 0, videoBytes: 0, videoBackgrounds: false },
};

function permissionsFor(role: OrgRole | null) {
  const has = (...roles: OrgRole[]) => Boolean(role && roles.includes(role));
  return {
    canPresent: has("owner", "admin", "worship_leader", "operator"),
    canUpload: has("owner", "admin", "worship_leader"),
    canSetDefault: has("owner", "admin"),
  };
}

export default async function StudioPage({
  params,
  searchParams,
}: PageProps<"/studio/[serviceId]">) {
  const { serviceId } = await params;
  const isQuick = serviceId === "quick";
  if (!isQuick && !z.uuid().safeParse(serviceId).success) notFound();

  const user = await getCurrentUser();
  const t = await getTranslations("workspace");
  // Guests may present public songs in the quick studio (no account, built-in looks only).
  if (!user && isQuick) {
    const add = z.uuid().safeParse((await searchParams).add);
    const tGuest = await getTranslations("guest");
    return (
      <Studio
        workspace={{ id: "guest", name: tGuest("studioName"), logoText: "", canEdit: false }}
        service={null}
        addSongId={add.success ? add.data : null}
        media={GUEST_MEDIA}
        permissions={permissionsFor(null)}
        guest
      />
    );
  }
  if (!user) redirect(`/${await getLocale()}/login?next=/studio/${serviceId}`);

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
        media={await getStudioMedia(org.id)}
        permissions={permissionsFor(service.role)}
      />
    );
  }

  const query = await searchParams;
  const workspaces = await getMyWorkspaces(user.id);
  const versesId = z.uuid().safeParse(query.verses);
  const verseList = versesId.success ? await getVerseList(versesId.data, user.id) : null;
  // A verse list is presented in its own church's studio.
  const active =
    workspaces.find((w) => w.id === verseList?.organizationId) ??
    (await resolveActiveWorkspace(workspaces));
  if (!active) notFound();
  const add = z.uuid().safeParse(query.add);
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
      addVerses={
        verseList
          ? {
              id: verseList.id,
              title: verseList.title,
              slideMode: verseList.slideMode,
              versesPerSlide: verseList.versesPerSlide,
              items: verseList.items,
            }
          : null
      }
      media={await getStudioMedia(active.id)}
      permissions={permissionsFor(active.role)}
    />
  );
}
