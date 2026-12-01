"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { getEntitlements, storageUsed } from "@/lib/entitlements";
import { checkRateLimits } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { MEDIA_BUCKET, SIGNED_URL_SECONDS, type UploadedBackground } from "./queries";
import {
  checkUpload,
  MEDIA_TYPES,
  sniffMediaType,
  type UploadProblem,
  type UploadPurpose,
} from "./validate";

const uuid = z.uuid();
const purposeSchema = z.enum(["background", "logo"]);
const FOLDER: Record<UploadPurpose, string> = { background: "backgrounds", logo: "logo" };
const ROLES: Record<UploadPurpose, string[]> = {
  background: ["owner", "admin", "worship_leader"],
  logo: ["owner", "admin"],
};

type Failure = UploadProblem | "notAllowed" | "quota" | "rateLimited" | "failed";

async function roleIn(organizationId: string, userId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("organization_members")
    .select("role")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .maybeSingle();
  return data?.role ?? null;
}

async function limitsFor(organizationId: string) {
  const e = await getEntitlements(organizationId);
  return {
    entitlements: e,
    limits: {
      imageBytes: e.limits.imageBytes,
      videoBytes: e.limits.videoBytes,
      videoBackgrounds: e.features.videoBackgrounds,
    },
  };
}

/**
 * Step 1 of an upload: checks role, type, size and storage quota, then returns a one-time
 * signed upload URL into the organization's folder. The browser sends the file straight to
 * storage (big videos never pass through our server).
 */
export async function prepareUploadAction(input: {
  organizationId: string;
  purpose: UploadPurpose;
  mimeType: string;
  size: number;
}): Promise<{ ok: true; path: string; token: string } | { ok: false; error: Failure }> {
  const user = await getCurrentUser();
  if (!user || !uuid.safeParse(input.organizationId).success)
    return { ok: false, error: "notAllowed" };
  const purpose = purposeSchema.safeParse(input.purpose);
  if (!purpose.success) return { ok: false, error: "type" };
  const role = await roleIn(input.organizationId, user.id);
  if (!role || !ROLES[purpose.data].includes(role)) return { ok: false, error: "notAllowed" };
  if (!(await checkRateLimits([{ policy: "uploadsPerUser", subject: user.id }])))
    return { ok: false, error: "rateLimited" };

  const { entitlements, limits } = await limitsFor(input.organizationId);
  const features = entitlements.features;
  if (purpose.data === "logo" ? !features.churchBranding : !features.customBackgrounds)
    return { ok: false, error: "notAllowed" };
  const problem = checkUpload(input.mimeType, Number(input.size), purpose.data, limits);
  if (problem) return { ok: false, error: problem };
  if (
    purpose.data === "background" &&
    (await storageUsed(input.organizationId)) + Number(input.size) >
      entitlements.limits.storageBytes
  )
    return { ok: false, error: "quota" };

  const ext = MEDIA_TYPES[input.mimeType as keyof typeof MEDIA_TYPES].ext;
  const path = `${input.organizationId}/${FOLDER[purpose.data]}/${crypto.randomUUID()}.${ext}`;
  const supabase = await createClient();
  // Storage policies decide again whether this user may write into that folder.
  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: "notAllowed" };
  return { ok: true, path, token: data.token };
}

/** Reads the first bytes and the real size of an uploaded object via a short-lived URL. */
async function inspect(path: string): Promise<{ head: Uint8Array; size: number } | null> {
  const supabase = await createClient();
  const { data } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(path, 60);
  if (!data?.signedUrl) return null;
  const res = await fetch(data.signedUrl, { headers: { Range: "bytes=0-63" }, cache: "no-store" });
  if (!res.ok) return null;
  const head = new Uint8Array(await res.arrayBuffer()).subarray(0, 64);
  const total = /\/(\d+)$/.exec(res.headers.get("content-range") ?? "")?.[1];
  const size = total ? Number(total) : Number(res.headers.get("content-length") ?? head.length);
  return { head, size };
}

async function discard(path: string) {
  await createAdminClient().storage.from(MEDIA_BUCKET).remove([path]);
}

/**
 * Step 2: checks the file that actually arrived (magic bytes, real size, quota) before it is
 * recorded. Anything that fails is deleted.
 */
export async function finalizeUploadAction(input: {
  organizationId: string;
  purpose: UploadPurpose;
  path: string;
  name: string;
}): Promise<
  { ok: true; background?: UploadedBackground; logoUrl?: string } | { ok: false; error: Failure }
> {
  const user = await getCurrentUser();
  const purpose = purposeSchema.safeParse(input.purpose);
  if (!user || !purpose.success || !uuid.safeParse(input.organizationId).success)
    return { ok: false, error: "notAllowed" };
  const prefix = `${input.organizationId}/${FOLDER[purpose.data]}/`;
  if (
    !input.path.startsWith(prefix) ||
    !/^[0-9a-f-]{36}\.[a-z0-9]{3,4}$/.test(input.path.slice(prefix.length))
  )
    return { ok: false, error: "notAllowed" };
  const role = await roleIn(input.organizationId, user.id);
  if (!role || !ROLES[purpose.data].includes(role)) return { ok: false, error: "notAllowed" };

  const file = await inspect(input.path);
  if (!file) return { ok: false, error: "failed" };
  const mime = sniffMediaType(file.head);
  const { entitlements, limits } = await limitsFor(input.organizationId);
  const problem = mime ? checkUpload(mime, file.size, purpose.data, limits) : "type";
  if (problem || !mime) {
    await discard(input.path);
    return { ok: false, error: problem ?? "type" };
  }

  const supabase = await createClient();
  if (purpose.data === "logo") {
    const { data: org } = await supabase
      .from("organizations")
      .select("logo_path")
      .eq("id", input.organizationId)
      .single();
    const { error } = await supabase
      .from("organizations")
      .update({ logo_path: input.path })
      .eq("id", input.organizationId);
    if (error) {
      await discard(input.path);
      return { ok: false, error: "notAllowed" };
    }
    if (org?.logo_path && org.logo_path !== input.path) await discard(org.logo_path);
    revalidatePath("/", "layout");
    const { data: signed } = await supabase.storage
      .from(MEDIA_BUCKET)
      .createSignedUrl(input.path, SIGNED_URL_SECONDS);
    return { ok: true, logoUrl: signed?.signedUrl };
  }

  if ((await storageUsed(input.organizationId)) + file.size > entitlements.limits.storageBytes) {
    await discard(input.path);
    return { ok: false, error: "quota" };
  }
  const name =
    input.name
      .normalize("NFC")
      .replace(/\.[a-z0-9]{2,5}$/i, "")
      .trim()
      .slice(0, 120) || "—";
  // Rows are written with server credentials after the checks above (clients can't insert).
  const { data: row, error } = await createAdminClient()
    .from("backgrounds")
    .insert({
      organization_id: input.organizationId,
      name,
      kind: MEDIA_TYPES[mime].kind,
      storage_path: input.path,
      mime_type: mime,
      file_size: file.size,
      created_by: user.id,
    })
    .select("id, name, kind, file_size")
    .single();
  if (error || !row) {
    await discard(input.path);
    return { ok: false, error: "failed" };
  }
  const { data: signed } = await supabase.storage
    .from(MEDIA_BUCKET)
    .createSignedUrl(input.path, SIGNED_URL_SECONDS);
  return {
    ok: true,
    background: {
      ref: `upload:${row.id}`,
      id: row.id,
      name: row.name,
      kind: row.kind,
      url: signed?.signedUrl ?? null,
      fileSize: Number(row.file_size),
    },
  };
}

/** Deletes an uploaded background (file, row and favourite). RLS: editors only. */
export async function deleteBackgroundAction(id: string): Promise<{ ok: boolean }> {
  if (!uuid.safeParse(id).success || !(await getCurrentUser())) return { ok: false };
  const supabase = await createClient();
  const { data: row } = await supabase
    .from("backgrounds")
    .select("organization_id, storage_path")
    .eq("id", id)
    .maybeSingle();
  if (!row) return { ok: false };
  const { data: deleted } = await supabase.from("backgrounds").delete().eq("id", id).select("id");
  if (!deleted?.length) return { ok: false };
  await supabase.storage.from(MEDIA_BUCKET).remove([row.storage_path]);
  await supabase
    .from("background_favorites")
    .delete()
    .eq("organization_id", row.organization_id)
    .eq("background_ref", `upload:${id}`);
  return { ok: true };
}

export async function removeLogoAction(organizationId: string): Promise<{ ok: boolean }> {
  if (!uuid.safeParse(organizationId).success || !(await getCurrentUser())) return { ok: false };
  const supabase = await createClient();
  const { data: org } = await supabase
    .from("organizations")
    .select("logo_path")
    .eq("id", organizationId)
    .single();
  const { data, error } = await supabase
    .from("organizations")
    .update({ logo_path: null })
    .eq("id", organizationId)
    .select("id");
  if (error || !data?.length) return { ok: false };
  if (org?.logo_path) await supabase.storage.from(MEDIA_BUCKET).remove([org.logo_path]);
  revalidatePath("/", "layout");
  return { ok: true };
}

const refSchema = z.string().regex(/^(upload:[0-9a-f-]{36}|[a-z0-9-]{1,64})$/);

export async function setFavoriteBackgroundAction(
  organizationId: string,
  ref: string,
  favorite: boolean,
): Promise<{ ok: boolean }> {
  if (!uuid.safeParse(organizationId).success || !refSchema.safeParse(ref).success)
    return { ok: false };
  if (!(await getCurrentUser())) return { ok: false };
  const supabase = await createClient();
  const { error } = favorite
    ? await supabase
        .from("background_favorites")
        .upsert(
          { organization_id: organizationId, background_ref: ref },
          { onConflict: "organization_id,background_ref", ignoreDuplicates: true },
        )
    : await supabase
        .from("background_favorites")
        .delete()
        .eq("organization_id", organizationId)
        .eq("background_ref", ref);
  return { ok: !error };
}
