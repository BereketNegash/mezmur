import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export const WORKSPACE_COOKIE = "mezmur_workspace";

export type OrgRole = Database["public"]["Enums"]["org_role"];
export type OrgType = Database["public"]["Enums"]["org_type"];

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  type: OrgType;
  role: OrgRole;
}

/** Workspaces the signed-in user belongs to (RLS-scoped). Personal workspace first. */
export const getMyWorkspaces = cache(async (userId: string): Promise<Workspace[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_members")
    .select("role, organizations!inner(id, name, slug, type, deleted_at)")
    .eq("user_id", userId)
    .is("organizations.deleted_at", null);
  if (error) throw error;
  return (data ?? [])
    .map((m) => ({
      id: m.organizations.id,
      name: m.organizations.name,
      slug: m.organizations.slug,
      type: m.organizations.type,
      role: m.role,
    }))
    .sort((a, b) =>
      a.type === b.type ? a.name.localeCompare(b.name) : a.type === "personal" ? -1 : 1,
    );
});

/** The active workspace: the cookie's choice if the user still belongs to it, else personal. */
export async function resolveActiveWorkspace(workspaces: Workspace[]): Promise<Workspace | null> {
  const chosen = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  return (
    workspaces.find((w) => w.id === chosen) ??
    workspaces.find((w) => w.type === "personal") ??
    workspaces[0] ??
    null
  );
}
