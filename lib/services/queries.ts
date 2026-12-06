import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { OrgRole } from "@/lib/workspaces/queries";

import { readCustomContent, type ServiceItem, type ServiceStatus } from "./schema";

const EDITOR_ROLES = new Set<OrgRole>(["owner", "admin", "worship_leader"]);
export const canPlanServices = (role: OrgRole | null | undefined) =>
  Boolean(role && EDITOR_ROLES.has(role));

export interface ServiceSummary {
  id: string;
  title: string;
  date: string | null;
  status: ServiceStatus;
  itemCount: number;
  updatedAt: string;
}

/** Services of one organization (RLS: members only), newest date first. */
export async function listServices(organizationId: string): Promise<ServiceSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("services")
    .select("id, title, service_date, status, updated_at, service_items(count)")
    .eq("organization_id", organizationId)
    .order("service_date", { ascending: false, nullsFirst: true })
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []).map((s) => ({
    id: s.id,
    title: s.title,
    date: s.service_date,
    status: s.status,
    itemCount: s.service_items[0]?.count ?? 0,
    updatedAt: s.updated_at,
  }));
}

export interface SongInfo {
  id: string;
  title: string;
  titleEn: string | null;
}

export interface PlannerService {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationType: "church" | "personal";
  title: string;
  date: string;
  notes: string;
  status: ServiceStatus;
  updatedAt: string;
  items: ServiceItem[];
  /** Songs the items refer to that the viewer can still see. */
  songs: Record<string, SongInfo>;
  myRole: OrgRole | null;
}

/** A service with its items, or null when it doesn't exist or the viewer isn't a member. */
export async function getService(
  serviceId: string,
  userId: string,
): Promise<PlannerService | null> {
  const supabase = await createClient();
  const { data: service, error } = await supabase
    .from("services")
    .select(
      "id, organization_id, title, service_date, notes, status, updated_at, organizations!inner(name, type), service_items(id, sort_order, kind, song_id, arrangement_id, section_id, verse_list_id, custom_content, theme_override_id, notes)",
    )
    .eq("id", serviceId)
    .order("sort_order", { referencedTable: "service_items" })
    .maybeSingle();
  if (error) throw error;
  if (!service) return null;

  const songIds = [
    ...new Set(service.service_items.map((i) => i.song_id).filter((id): id is string => !!id)),
  ];
  const [songs, membership] = await Promise.all([
    songIds.length
      ? supabase.from("songs").select("id, title_am, title_en").in("id", songIds)
      : Promise.resolve({
          data: [] as { id: string; title_am: string; title_en: string | null }[],
        }),
    supabase
      .from("organization_members")
      .select("role")
      .eq("organization_id", service.organization_id)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  return {
    id: service.id,
    organizationId: service.organization_id,
    organizationName: service.organizations.name,
    organizationType: service.organizations.type,
    title: service.title,
    date: service.service_date ?? "",
    notes: service.notes ?? "",
    status: service.status,
    updatedAt: service.updated_at,
    items: service.service_items.map((i) => {
      const custom = readCustomContent(i.custom_content);
      return {
        id: i.id,
        kind: i.kind,
        songId: i.song_id,
        arrangementId: i.arrangement_id,
        sectionId: i.section_id,
        verseListId: i.verse_list_id,
        title: custom.title,
        text: custom.text,
        reference: custom.reference,
        notes: i.notes ?? "",
        themeId: i.theme_override_id,
      };
    }),
    songs: Object.fromEntries(
      (songs.data ?? []).map((s) => [s.id, { id: s.id, title: s.title_am, titleEn: s.title_en }]),
    ),
    myRole: membership.data?.role ?? null,
  };
}
