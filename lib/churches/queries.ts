import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type OrgRole = Database["public"]["Enums"]["org_role"];

export interface Church {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  country: string | null;
  description: string | null;
  defaultLocale: "am" | "en";
  myRole: OrgRole;
}

/** A church the signed-in user belongs to, by slug (RLS), with their role. */
export const getChurchBySlug = cache(
  async (slug: string, userId: string): Promise<Church | null> => {
    if (!/^[a-z0-9-]{1,63}$/.test(slug)) return null;
    const supabase = await createClient();
    const { data: org } = await supabase
      .from("organizations")
      .select("id, name, slug, city, country, description, default_locale, type")
      .eq("slug", slug)
      .eq("type", "church")
      .maybeSingle();
    if (!org) return null;
    const { data: me } = await supabase
      .from("organization_members")
      .select("role")
      .eq("organization_id", org.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!me) return null;
    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      city: org.city,
      country: org.country,
      description: org.description,
      defaultLocale: org.default_locale === "en" ? "en" : "am",
      myRole: me.role,
    };
  },
);

export interface Member {
  userId: string;
  displayName: string;
  role: OrgRole;
  joinedAt: string;
}

export async function getMembers(organizationId: string): Promise<Member[]> {
  const supabase = await createClient();
  const { data: members, error } = await supabase
    .from("organization_members")
    .select("user_id, role, created_at")
    .eq("organization_id", organizationId)
    .order("created_at");
  if (error) throw error;
  const ids = (members ?? []).map((m) => m.user_id);
  const { data: profiles } = ids.length
    ? await supabase.from("profiles").select("id, display_name").in("id", ids)
    : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id, p.display_name]));
  const rank: Record<OrgRole, number> = {
    owner: 0,
    admin: 1,
    worship_leader: 2,
    operator: 3,
    musician: 4,
    member: 5,
  };
  return (members ?? [])
    .map((m) => ({
      userId: m.user_id,
      displayName: names.get(m.user_id) || "—",
      role: m.role,
      joinedAt: m.created_at,
    }))
    .sort((a, b) => rank[a.role] - rank[b.role] || a.displayName.localeCompare(b.displayName));
}

export interface PendingInvite {
  id: string;
  email: string;
  role: OrgRole;
  expiresAt: string;
}

/** Open invites (owner/admin only; RLS returns nothing to others). */
export async function getOpenInvites(organizationId: string): Promise<PendingInvite[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("organization_invites")
    .select("id, email, role, expires_at")
    .eq("organization_id", organizationId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  return (data ?? []).map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    expiresAt: i.expires_at,
  }));
}
