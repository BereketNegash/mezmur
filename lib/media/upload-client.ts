"use client";

import { createClient } from "@/lib/supabase/client";

import { finalizeUploadAction, prepareUploadAction } from "./actions";
import type { UploadedBackground } from "./queries";
import type { UploadPurpose } from "./validate";

export type UploadError =
  "type" | "tooBig" | "videoNotIncluded" | "quota" | "notAllowed" | "rateLimited" | "failed";

/**
 * Uploads a file into the organization's private media folder: the server checks it may,
 * the browser sends the bytes straight to storage, then the server checks what arrived.
 */
export async function uploadMedia(
  file: File,
  organizationId: string,
  purpose: UploadPurpose,
): Promise<
  | { ok: true; background?: UploadedBackground; logoUrl?: string }
  | { ok: false; error: UploadError }
> {
  try {
    const prepared = await prepareUploadAction({
      organizationId,
      purpose,
      mimeType: file.type,
      size: file.size,
    });
    if (!prepared.ok) return prepared;
    const { error } = await createClient()
      .storage.from("org-media")
      .uploadToSignedUrl(prepared.path, prepared.token, file, { contentType: file.type });
    if (error) return { ok: false, error: "failed" };
    return await finalizeUploadAction({
      organizationId,
      purpose,
      path: prepared.path,
      name: file.name,
    });
  } catch {
    return { ok: false, error: "failed" };
  }
}

export function formatBytes(bytes: number, locale: string): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 1024
    ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(mb / 1024)} GB`
    : `${new Intl.NumberFormat(locale, { maximumFractionDigits: mb < 10 ? 1 : 0 }).format(mb)} MB`;
}
