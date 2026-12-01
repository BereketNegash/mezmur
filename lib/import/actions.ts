"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { checkRateLimits } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { songSchema, toSavePayload } from "@/lib/validation/song";

const uuid = z.uuid();
const BATCH = 25;

export type ImportBatchResult =
  | { ok: true; results: { id: string; ok: boolean }[] }
  | { ok: false; error: "notAllowed" | "rateLimited" | "invalid" };

/**
 * Saves a batch of imported songs into one workspace. Each song is validated like an editor
 * save and written with `save_song` (RLS decides whether the caller may write there).
 */
export async function importSongsAction(
  organizationId: string,
  songs: unknown[],
): Promise<ImportBatchResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "notAllowed" };
  if (!uuid.safeParse(organizationId).success || !Array.isArray(songs) || songs.length > BATCH)
    return { ok: false, error: "invalid" };
  if (!(await checkRateLimits([{ policy: "importBatchesPerUser", subject: user.id }])))
    return { ok: false, error: "rateLimited" };

  const supabase = await createClient();
  const results: { id: string; ok: boolean }[] = [];
  for (const input of songs) {
    const parsed = songSchema.safeParse(input);
    const id =
      input && typeof input === "object" && typeof (input as { id?: unknown }).id === "string"
        ? (input as { id: string }).id
        : "";
    if (!parsed.success || parsed.data.organizationId !== organizationId) {
      results.push({ id, ok: false });
      continue;
    }
    const { error } = await supabase.rpc("save_song", { p_song: toSavePayload(parsed.data) });
    if (error?.code === "42501") return { ok: false, error: "notAllowed" };
    if (error) console.error("import save_song failed", error.code, error.message);
    results.push({ id: parsed.data.id, ok: !error });
  }
  revalidatePath("/[locale]/library", "page");
  return { ok: true, results };
}

const checkSchema = z
  .array(
    z.object({
      key: z.string().max(400),
      title: z.string().max(300),
      firstLine: z.string().max(300),
    }),
  )
  .max(100);

/** Songs already in the workspace that look like the ones being imported (by key). */
export async function findExistingSongsAction(
  organizationId: string,
  items: { key: string; title: string; firstLine: string }[],
): Promise<Record<string, { id: string; title: string }>> {
  const parsed = checkSchema.safeParse(items);
  if (!uuid.safeParse(organizationId).success || !parsed.success || !(await getCurrentUser()))
    return {};
  const supabase = await createClient();
  const found: Record<string, { id: string; title: string }> = {};
  for (let i = 0; i < parsed.data.length; i += 10) {
    await Promise.all(
      parsed.data.slice(i, i + 10).map(async (item) => {
        const { data } = await supabase.rpc("find_similar_songs", {
          p_organization_id: organizationId,
          p_title: item.title,
          p_first_line: item.firstLine,
        });
        const match = data?.[0];
        if (match) found[item.key] = { id: match.id, title: match.title_am };
      }),
    );
  }
  return found;
}
