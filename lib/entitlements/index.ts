import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * What an organization's plan allows (Spec §6, §9.10). Checked on the server; the UI only
 * reflects it.
 *
 * PLACEHOLDER until billing (M5): every organization gets the same generous limits below.
 * M5 replaces `planFor` with a lookup of the organization's subscription and the `plans`
 * table — callers don't change.
 */
export interface Entitlements {
  plan: "placeholder";
  features: {
    customThemes: boolean;
    customBackgrounds: boolean;
    videoBackgrounds: boolean;
    churchBranding: boolean;
  };
  limits: {
    imageBytes: number;
    videoBytes: number;
    storageBytes: number;
  };
}

const MB = 1024 * 1024;

const PLACEHOLDER: Entitlements = {
  plan: "placeholder",
  features: {
    customThemes: true,
    customBackgrounds: true,
    videoBackgrounds: true,
    churchBranding: true,
  },
  limits: { imageBytes: 5 * MB, videoBytes: 50 * MB, storageBytes: 1024 * MB },
};

export async function getEntitlements(organizationId: string): Promise<Entitlements> {
  void organizationId;
  return PLACEHOLDER;
}

/** Bytes of uploaded backgrounds the organization stores (server credentials: exact total). */
export async function storageUsed(organizationId: string): Promise<number> {
  const { data, error } = await createAdminClient()
    .from("backgrounds")
    .select("file_size")
    .eq("organization_id", organizationId);
  if (error) throw error;
  return (data ?? []).reduce((sum, row) => sum + Number(row.file_size), 0);
}
