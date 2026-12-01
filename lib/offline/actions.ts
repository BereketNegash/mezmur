"use server";

import { getTranslations } from "next-intl/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { getStudioMedia, type StudioMedia } from "@/lib/media/queries";
import { loadSongsForPresentation, type PresentationSong } from "@/lib/studio/actions";
import { loadServiceForStudio } from "@/lib/studio/service";
import type { SetEntry } from "@/lib/studio/set-entries";

export interface OfflineServiceData {
  service: { id: string; title: string; updatedAt: string; entries: SetEntry[] };
  date: string | null;
  workspace: { id: string; name: string; logoText: string };
  songs: PresentationSong[];
  /** Signed URLs (12 h) — the browser downloads the files right away. */
  media: StudioMedia;
}

/** Everything needed to present a service without the network (RLS: members only). */
export async function getOfflineServiceAction(
  serviceId: string,
): Promise<OfflineServiceData | null> {
  const user = await getCurrentUser();
  if (!user || !z.uuid().safeParse(serviceId).success) return null;
  const service = await loadServiceForStudio(serviceId, user.id);
  if (!service) return null;
  const org = service.organization;
  const songIds = service.entries.flatMap((e) => (e.kind === "song" ? [e.songId] : []));
  const [songs, media, t] = await Promise.all([
    loadSongsForPresentation(songIds, org.id),
    getStudioMedia(org.id),
    getTranslations("workspace"),
  ]);
  return {
    service: {
      id: service.id,
      title: service.title,
      updatedAt: service.updatedAt,
      entries: service.entries,
    },
    date: service.date,
    workspace: {
      id: org.id,
      name: org.type === "personal" ? t("personal") : org.name,
      logoText: org.type === "church" ? org.name : "",
    },
    songs,
    media,
  };
}
