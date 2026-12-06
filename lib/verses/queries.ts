import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { OrgRole } from "@/lib/workspaces/queries";

import type { PresentationVerseList, VerseItem, VerseList } from "./schema";

// Same people who plan services (owner, admin, worship leader) prepare sermon verses.
const EDITOR_ROLES = new Set<OrgRole>(["owner", "admin", "worship_leader"]);
export const canEditVerses = (role: OrgRole | null | undefined) =>
  Boolean(role && EDITOR_ROLES.has(role));

export interface VerseListSummary {
  id: string;
  title: string;
  verseCount: number;
  updatedAt: string;
}

/** Verse lists of one workspace (RLS: members only), most recently changed first. */
export async function listVerseLists(organizationId: string): Promise<VerseListSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("verse_lists")
    .select("id, title, updated_at, verse_list_items(count)")
    .eq("organization_id", organizationId)
    .order("updated_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  return (data ?? []).map((l) => ({
    id: l.id,
    title: l.title,
    verseCount: l.verse_list_items[0]?.count ?? 0,
    updatedAt: l.updated_at,
  }));
}

export interface EditorVerseList extends VerseList {
  updatedAt: string;
  myRole: OrgRole | null;
}

const asBreak = (v: string): VerseItem["breakBefore"] =>
  v === "before" || v === "join" ? v : "auto";

/** A list with its verses, or null when it doesn't exist or the viewer isn't a member. */
export async function getVerseList(
  listId: string,
  userId: string,
): Promise<EditorVerseList | null> {
  const supabase = await createClient();
  const { data: list, error } = await supabase
    .from("verse_lists")
    .select(
      "id, organization_id, title, slide_mode, verses_per_slide, updated_at, verse_list_items(id, sort_order, reference, verse_number, text, break_before)",
    )
    .eq("id", listId)
    .order("sort_order", { referencedTable: "verse_list_items" })
    .maybeSingle();
  if (error) throw error;
  if (!list) return null;
  const { data: membership } = await supabase
    .from("organization_members")
    .select("role")
    .eq("organization_id", list.organization_id)
    .eq("user_id", userId)
    .maybeSingle();
  return {
    id: list.id,
    organizationId: list.organization_id,
    title: list.title,
    slideMode: list.slide_mode === "fixed" ? "fixed" : "auto",
    versesPerSlide: list.verses_per_slide,
    updatedAt: list.updated_at,
    items: list.verse_list_items.map((v) => ({
      id: v.id,
      reference: v.reference,
      verseNumber: v.verse_number,
      text: v.text,
      breakBefore: asBreak(v.break_before),
    })),
    myRole: membership?.role ?? null,
  };
}

/**
 * Lists with their verses, for presenting (RLS: lists of churches the viewer belongs to;
 * deleted lists are left out). Keyed by list id.
 */
export async function getVerseListsForPresentation(
  listIds: string[],
): Promise<Record<string, PresentationVerseList>> {
  const ids = [...new Set(listIds)].slice(0, 200);
  if (ids.length === 0) return {};
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("verse_lists")
    .select(
      "id, title, slide_mode, verses_per_slide, verse_list_items(id, sort_order, reference, verse_number, text, break_before)",
    )
    .in("id", ids)
    .order("sort_order", { referencedTable: "verse_list_items" });
  if (error) throw error;
  return Object.fromEntries(
    (data ?? []).map((l) => [
      l.id,
      {
        id: l.id,
        title: l.title,
        slideMode: l.slide_mode === "fixed" ? "fixed" : "auto",
        versesPerSlide: l.verses_per_slide,
        items: l.verse_list_items.map((v) => ({
          id: v.id,
          reference: v.reference,
          verseNumber: v.verse_number,
          text: v.text,
          breakBefore: asBreak(v.break_before),
        })),
      } satisfies PresentationVerseList,
    ]),
  );
}
