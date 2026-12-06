import "server-only";

import { canPlanServices, getService } from "@/lib/services/queries";
import type { OrgRole } from "@/lib/workspaces/queries";
import { createClient } from "@/lib/supabase/server";
import { getVerseListsForPresentation } from "@/lib/verses/queries";

import type { SetEntry } from "./set-entries";

export interface StudioService {
  id: string;
  title: string;
  updatedAt: string;
  date: string | null;
  entries: SetEntry[];
  organization: { id: string; name: string; type: "church" | "personal" };
  canEdit: boolean;
  role: OrgRole | null;
}

/** A planned service as studio set entries (null if missing or not visible to the viewer). */
export async function loadServiceForStudio(
  serviceId: string,
  userId: string,
): Promise<StudioService | null> {
  const service = await getService(serviceId, userId);
  if (!service) return null;

  const arrangementIds = service.items
    .map((i) => (i.kind === "song" ? i.arrangementId : null))
    .filter((id): id is string => !!id);
  const sequences = new Map<string, string[]>();
  if (arrangementIds.length) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("song_arrangements")
      .select("id, sequence")
      .in("id", arrangementIds);
    for (const a of data ?? [])
      if (Array.isArray(a.sequence))
        sequences.set(
          a.id,
          a.sequence.filter((v): v is string => typeof v === "string"),
        );
  }

  // Sermon verse lists: their verses travel with the entries (and so into offline downloads).
  const verseLists = await getVerseListsForPresentation(
    service.items.flatMap((i) => (i.kind === "verses" && i.verseListId ? [i.verseListId] : [])),
  );

  return {
    id: service.id,
    title: service.title,
    updatedAt: service.updatedAt,
    date: service.date || null,
    organization: {
      id: service.organizationId,
      name: service.organizationName,
      type: service.organizationType,
    },
    canEdit: canPlanServices(service.myRole),
    role: service.myRole,
    entries: service.items.flatMap((item): SetEntry[] => {
      if (item.kind === "song") {
        // A song that was deleted or hidden since the service was planned is skipped.
        if (!item.songId || !service.songs[item.songId]) return [];
        return [
          {
            id: item.id,
            kind: "song",
            songId: item.songId,
            sequence: item.arrangementId ? (sequences.get(item.arrangementId) ?? null) : null,
            sectionId: item.sectionId,
            themeId: item.themeId,
          },
        ];
      }
      if (item.kind === "verses") {
        // A list that was deleted since the service was planned is skipped.
        const list = item.verseListId ? verseLists[item.verseListId] : undefined;
        if (!list) return [];
        return [{ id: item.id, kind: "verses", verseListId: list.id, list, themeId: item.themeId }];
      }
      return [
        {
          id: item.id,
          kind: item.kind,
          title: item.title,
          text: item.text,
          reference: item.reference,
          themeId: item.themeId,
        },
      ];
    }),
  };
}
