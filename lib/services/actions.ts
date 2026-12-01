"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { getService, type SongInfo } from "./queries";
import { serviceSchema, toSavePayload, type Service } from "./schema";

export type SaveServiceResult =
  | { ok: true; id: string; updatedAt: string }
  | { ok: false; error: "invalid" | "notAllowed" | "conflict" | "failed" };

/**
 * Autosave target for the planner. Last write wins, but a save based on an older version
 * is refused with "conflict" unless the user chose to overwrite (`force`).
 */
export async function saveServiceAction(
  input: unknown,
  expectedUpdatedAt: string | null,
  force = false,
): Promise<SaveServiceResult> {
  if (!(await getCurrentUser())) return { ok: false, error: "notAllowed" };
  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_service", {
    p_service: toSavePayload(parsed.data),
    p_expected_updated_at: expectedUpdatedAt ?? undefined,
    p_force: force,
  });
  if (error) {
    if (error.message.includes("service_conflict")) return { ok: false, error: "conflict" };
    if (error.code === "42501") return { ok: false, error: "notAllowed" };
    if (error.code === "22023" || error.code === "23514") return { ok: false, error: "invalid" };
    console.error("save_service failed", error.code, error.message);
    return { ok: false, error: "failed" };
  }
  // No revalidatePath here: pages showing services are dynamic, and revalidating would
  // re-render the planner on every autosave.
  const result = data as { id: string; updated_at: string };
  return { ok: true, id: result.id, updatedAt: result.updated_at };
}

const uuid = z.uuid();
const date = z.union([z.iso.date(), z.literal("")]);

/** "Copy last Sunday": a new draft with the same items, optionally for another date. */
export async function copyServiceAction(
  serviceId: string,
  newDate: string,
): Promise<{ ok: true; id: string } | { ok: false }> {
  if (!uuid.safeParse(serviceId).success || !date.safeParse(newDate).success) return { ok: false };
  if (!(await getCurrentUser())) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("copy_service", {
    p_service_id: serviceId,
    p_date: newDate || undefined,
  });
  if (error || !data) return { ok: false };
  revalidatePath("/[locale]/services", "page");
  return { ok: true, id: data };
}

export async function deleteServiceAction(serviceId: string): Promise<{ ok: boolean }> {
  if (!uuid.safeParse(serviceId).success || !(await getCurrentUser())) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_service", { p_service_id: serviceId });
  if (!error) revalidatePath("/[locale]/services", "page");
  return { ok: !error };
}

export interface SongChoices {
  sections: { id: string; type: string; number: number | null; label: string | null }[];
  arrangements: { id: string; name: string; isDefault: boolean }[];
}

/** What can be chosen for a song item: the church's singing orders and single sections. */
export async function songChoicesAction(
  songId: string,
  organizationId: string,
): Promise<SongChoices> {
  if (!uuid.safeParse(songId).success || !uuid.safeParse(organizationId).success)
    return { sections: [], arrangements: [] };
  if (!(await getCurrentUser())) return { sections: [], arrangements: [] };
  const supabase = await createClient();
  const [sections, arrangements] = await Promise.all([
    supabase
      .from("song_sections")
      .select("id, type, number, label")
      .eq("song_id", songId)
      .order("sort_order"),
    supabase
      .from("song_arrangements")
      .select("id, name, is_default")
      .eq("song_id", songId)
      .eq("organization_id", organizationId)
      .order("name"),
  ]);
  return {
    sections: sections.data ?? [],
    arrangements: (arrangements.data ?? []).map((a) => ({
      id: a.id,
      name: a.name,
      isDefault: a.is_default,
    })),
  };
}

/** The latest saved version (planner: "Load their version" after a conflict). */
export async function loadServiceAction(
  serviceId: string,
): Promise<{ service: Service; songs: Record<string, SongInfo>; updatedAt: string } | null> {
  const user = await getCurrentUser();
  if (!uuid.safeParse(serviceId).success || !user) return null;
  const s = await getService(serviceId, user.id);
  if (!s) return null;
  return {
    service: {
      id: s.id,
      organizationId: s.organizationId,
      title: s.title,
      date: s.date,
      notes: s.notes,
      status: s.status,
      items: s.items,
    },
    songs: s.songs,
    updatedAt: s.updatedAt,
  };
}
