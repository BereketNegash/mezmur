import { randomBytes, createHash } from "node:crypto";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

type Client = SupabaseClient<Database>;
export type OrgRole = Database["public"]["Enums"]["org_role"];

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = () => process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secretKey = () => process.env.SUPABASE_SECRET_KEY!;

const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } } as const;

/** Server-credential client. Bypasses RLS — use only to arrange test data. */
export function adminClient(): Client {
  return createClient<Database>(url(), secretKey(), clientOptions);
}

/** Unauthenticated client (the `anon` role). */
export function anonClient(): Client {
  return createClient<Database>(url(), publishableKey(), clientOptions);
}

export interface TestUser {
  id: string;
  email: string;
  client: Client;
  personalOrgId: string;
}

const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];

const runId = randomBytes(4).toString("hex");
let counter = 0;

export function uniqueEmail(label: string): string {
  counter += 1;
  return `rls-${label}-${runId}-${counter}@example.test`;
}

export async function createTestUser(label: string): Promise<TestUser> {
  const admin = adminClient();
  const email = uniqueEmail(label);
  const password = `Pw-${randomBytes(8).toString("hex")}1`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: `Test ${label}` },
  });
  if (error || !data.user) throw error ?? new Error("createUser failed");
  createdUserIds.push(data.user.id);

  const client = anonClient();
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;

  const { data: membership, error: mError } = await admin
    .from("organization_members")
    .select("organization_id, organizations!inner(type)")
    .eq("user_id", data.user.id)
    .eq("organizations.type", "personal")
    .single();
  if (mError) throw mError;

  return { id: data.user.id, email, client, personalOrgId: membership.organization_id };
}

/** Creates a church organization owned by `owner` (arranged with server credentials). */
export async function createChurch(owner: TestUser, name = "Test Church"): Promise<string> {
  const admin = adminClient();
  const slug = `church-${runId}-${randomBytes(3).toString("hex")}`;
  const { data, error } = await admin
    .from("organizations")
    .insert({ name, slug, type: "church", created_by: owner.id })
    .select("id")
    .single();
  if (error) throw error;
  createdOrgIds.push(data.id);
  await addMember(data.id, owner, "owner");
  return data.id;
}

export async function addMember(orgId: string, user: TestUser, role: OrgRole): Promise<void> {
  const { error } = await adminClient()
    .from("organization_members")
    .insert({ organization_id: orgId, user_id: user.id, role });
  if (error) throw error;
}

export async function roleOf(orgId: string, userId: string): Promise<OrgRole | null> {
  const { data, error } = await adminClient()
    .from("organization_members")
    .select("role")
    .eq("organization_id", orgId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data?.role ?? null;
}

export function newInviteToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: createHash("sha256").update(token, "utf8").digest("hex") };
}

export async function cleanup(): Promise<void> {
  const admin = adminClient();
  if (createdOrgIds.length) {
    await admin.from("organizations").delete().in("id", createdOrgIds.splice(0));
  }
  for (const id of createdUserIds.splice(0)) {
    await admin.auth.admin.deleteUser(id);
  }
}
