/**
 * Service planner data shapes (Spec §9.4), shared by the planner (client) and the save
 * action (server). The database checks the same limits again.
 */
import { z } from "zod";

export const SERVICE_ITEM_KINDS = [
  "song",
  "custom",
  "scripture",
  "announcement",
  "blank",
  "verses",
] as const;
export type ServiceItemKind = (typeof SERVICE_ITEM_KINDS)[number];
export const SERVICE_STATUSES = ["draft", "ready"] as const;
export type ServiceStatus = (typeof SERVICE_STATUSES)[number];

export const MAX_SERVICE_ITEMS = 200;

export const serviceItemSchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(SERVICE_ITEM_KINDS),
    songId: z.uuid().nullable(),
    arrangementId: z.uuid().nullable(),
    sectionId: z.uuid().nullable(),
    /** The sermon verse list a "verses" item shows. */
    verseListId: z.uuid().nullable().default(null),
    title: z.string().max(200),
    text: z.string().max(8000),
    reference: z.string().max(200),
    notes: z.string().max(2000),
    /** A church theme for this item (Spec §9.7). */
    themeId: z.uuid().nullable().default(null),
  })
  .refine((item) => item.kind !== "song" || item.songId !== null, { path: ["songId"] })
  .refine((item) => item.kind !== "verses" || item.verseListId !== null, {
    path: ["verseListId"],
  });
export type ServiceItem = z.infer<typeof serviceItemSchema>;

export const serviceSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  title: z.string().trim().min(1).max(160),
  date: z.union([z.iso.date(), z.literal("")]),
  notes: z.string().max(4000),
  status: z.enum(SERVICE_STATUSES),
  items: z.array(serviceItemSchema).max(MAX_SERVICE_ITEMS),
});
export type Service = z.infer<typeof serviceSchema>;

export function emptyItem(
  kind: ServiceItemKind,
  songId: string | null = null,
  verseListId: string | null = null,
): ServiceItem {
  return {
    id: crypto.randomUUID(),
    kind,
    songId: kind === "song" ? songId : null,
    arrangementId: null,
    sectionId: null,
    verseListId: kind === "verses" ? verseListId : null,
    title: "",
    text: "",
    reference: "",
    notes: "",
    themeId: null,
  };
}

/** A copy of an item with a fresh id (planner "Duplicate"). */
export function duplicateItem(item: ServiceItem): ServiceItem {
  return { ...item, id: crypto.randomUUID() };
}

/** The JSON `save_service` expects. */
export function toSavePayload(service: Service) {
  return {
    id: service.id,
    organization_id: service.organizationId,
    title: service.title.trim(),
    service_date: service.date,
    notes: service.notes,
    status: service.status,
    items: service.items.map((item) => ({
      id: item.id,
      kind: item.kind,
      song_id: item.kind === "song" ? item.songId : null,
      arrangement_id: item.kind === "song" ? item.arrangementId : null,
      section_id: item.kind === "song" ? item.sectionId : null,
      verse_list_id: item.kind === "verses" ? item.verseListId : null,
      custom_content:
        item.kind === "song" || item.kind === "blank" || item.kind === "verses"
          ? {}
          : { title: item.title.trim(), text: item.text, reference: item.reference.trim() },
      notes: item.notes,
      theme_override_id: item.themeId,
    })),
  };
}

/** Reads `custom_content` jsonb defensively (it is free-form in the database). */
export function readCustomContent(value: unknown): {
  title: string;
  text: string;
  reference: string;
} {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const str = (x: unknown) => (typeof x === "string" ? x : "");
  return { title: str(v.title), text: str(v.text), reference: str(v.reference) };
}
