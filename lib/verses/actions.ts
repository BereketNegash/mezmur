"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import {
  getVerseList,
  getVerseListsForPresentation,
  listVerseLists,
  type VerseListSummary,
} from "./queries";
import {
  toSavePayload,
  verseListSchema,
  type PresentationVerseList,
  type VerseList,
} from "./schema";

export type SaveVerseListResult =
  | { ok: true; id: string; updatedAt: string }
  | { ok: false; error: "invalid" | "notAllowed" | "conflict" | "failed" };

/**
 * Autosave target for the verse list editor. A save based on an older version is refused
 * with "conflict" unless the user chose to overwrite (`force`).
 */
export async function saveVerseListAction(
  input: unknown,
  expectedUpdatedAt: string | null,
  force = false,
): Promise<SaveVerseListResult> {
  if (!(await getCurrentUser())) return { ok: false, error: "notAllowed" };
  const parsed = verseListSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_verse_list", {
    p_list: toSavePayload(parsed.data),
    p_expected_updated_at: expectedUpdatedAt ?? undefined,
    p_force: force,
  });
  if (error) {
    if (error.message.includes("verse_list_conflict")) return { ok: false, error: "conflict" };
    if (error.code === "42501") return { ok: false, error: "notAllowed" };
    if (error.code === "22023" || error.code === "23514") return { ok: false, error: "invalid" };
    console.error("save_verse_list failed", error.code, error.message);
    return { ok: false, error: "failed" };
  }
  const result = data as { id: string; updated_at: string };
  return { ok: true, id: result.id, updatedAt: result.updated_at };
}

const uuid = z.uuid();

/** A copy of a list (same verses and slide settings) to reuse for another sermon. */
export async function copyVerseListAction(
  listId: string,
  title: string,
): Promise<{ ok: true; id: string } | { ok: false }> {
  if (!uuid.safeParse(listId).success || !(await getCurrentUser())) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("copy_verse_list", {
    p_list_id: listId,
    p_title: title.slice(0, 160),
  });
  if (error || !data) return { ok: false };
  revalidatePath("/[locale]/verses", "page");
  return { ok: true, id: data };
}

export async function deleteVerseListAction(listId: string): Promise<{ ok: boolean }> {
  if (!uuid.safeParse(listId).success || !(await getCurrentUser())) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_verse_list", { p_list_id: listId });
  if (!error) revalidatePath("/[locale]/verses", "page");
  return { ok: !error };
}

/** The latest saved version (editor: "Load their version" after a conflict). */
export async function loadVerseListAction(
  listId: string,
): Promise<{ list: VerseList; updatedAt: string } | null> {
  const user = await getCurrentUser();
  if (!uuid.safeParse(listId).success || !user) return null;
  const l = await getVerseList(listId, user.id);
  if (!l) return null;
  const { updatedAt, myRole: _role, ...list } = l;
  return { list, updatedAt };
}

/** The latest verses of lists in the studio's set (refreshed when the studio regains focus). */
export async function loadVerseListsForPresentationAction(
  listIds: string[],
): Promise<Record<string, PresentationVerseList>> {
  const ids = z.array(uuid).max(200).safeParse(listIds);
  if (!ids.success || !(await getCurrentUser())) return {};
  return getVerseListsForPresentation(ids.data);
}

/** A church's lists for the service planner's picker (refreshed when the planner regains focus). */
export async function listVerseListsAction(
  organizationId: string,
): Promise<VerseListSummary[] | null> {
  if (!uuid.safeParse(organizationId).success || !(await getCurrentUser())) return null;
  return listVerseLists(organizationId);
}
