"use server";

import { createHash, randomBytes } from "node:crypto";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";

import { isAppLocale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth/session";
import { inviteEmail, sendEmail } from "@/lib/email/mailer";
import { checkRateLimits } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { emailSchema } from "@/lib/validation/auth";
import { fieldErrorsFrom, type FormState } from "@/lib/validation/form-state";
import { WORKSPACE_COOKIE } from "@/lib/workspaces/queries";

const uuid = z.uuid();
const ROLES = ["admin", "worship_leader", "operator", "musician", "member"] as const;

export const churchSchema = z.object({
  name: z.string().trim().min(1, { error: "nameRequired" }).max(120, { error: "tooLong" }),
  city: z.string().trim().max(120, { error: "tooLong" }).default(""),
  country: z.string().trim().max(80, { error: "tooLong" }).default(""),
  defaultLocale: z.enum(["am", "en"]).default("am"),
  description: z.string().trim().max(2000, { error: "tooLong" }).default(""),
});

async function rememberWorkspace(id: string) {
  (await cookies()).set(WORKSPACE_COOKIE, id, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
}

const siteUrl = () =>
  (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

export async function createChurchAction(
  _prev: FormState & { slug?: string },
  formData: FormData,
): Promise<FormState & { slug?: string }> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "common.errors.generic" };
  const parsed = churchSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  if (!(await checkRateLimits([{ policy: "churchesPerUser", subject: user.id }]))) {
    return { status: "error", message: "common.errors.rateLimited" };
  }
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_church", {
    p_name: parsed.data.name.normalize("NFC"),
    p_city: parsed.data.city,
    p_country: parsed.data.country,
    p_default_locale: parsed.data.defaultLocale,
  });
  if (error || !id) {
    return {
      status: "error",
      message: error?.message.includes("too_many")
        ? "church.errors.tooMany"
        : "common.errors.generic",
    };
  }
  const { data: org } = await supabase.from("organizations").select("slug").eq("id", id).single();
  await rememberWorkspace(id);
  revalidatePath("/", "layout");
  return { status: "success", slug: org?.slug };
}

export async function updateChurchAction(
  organizationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!uuid.safeParse(organizationId).success || !(await getCurrentUser()))
    return { status: "error", message: "common.errors.generic" };
  const parsed = churchSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .update({
      name: parsed.data.name.normalize("NFC"),
      city: parsed.data.city || null,
      country: parsed.data.country || null,
      default_locale: parsed.data.defaultLocale,
      description: parsed.data.description || null,
    })
    .eq("id", organizationId)
    .select("id");
  if (error || !data?.length) return { status: "error", message: "church.errors.notAllowed" };
  revalidatePath("/", "layout");
  return { status: "success", message: "church.settings.saved" };
}

export type InviteResult =
  | { ok: true; link: string; emailed: boolean }
  | {
      ok: false;
      error:
        "invalid" | "notAllowed" | "alreadyInvited" | "alreadyMember" | "rateLimited" | "failed";
    };

/** Creates an invite. The raw token only exists in the returned link and the email. */
export async function inviteMemberAction(
  organizationId: string,
  email: string,
  role: string,
): Promise<InviteResult> {
  const user = await getCurrentUser();
  const parsedEmail = emailSchema.safeParse(email);
  const parsedRole = z.enum(ROLES).safeParse(role);
  if (
    !user ||
    !uuid.safeParse(organizationId).success ||
    !parsedEmail.success ||
    !parsedRole.success
  ) {
    return { ok: false, error: "invalid" };
  }
  if (!(await checkRateLimits([{ policy: "invitesPerUser", subject: user.id }])))
    return { ok: false, error: "rateLimited" };

  const supabase = await createClient();
  const { data: org } = await supabase
    .from("organizations")
    .select("name, default_locale")
    .eq("id", organizationId)
    .maybeSingle();
  if (!org) return { ok: false, error: "notAllowed" };

  const token = randomBytes(32).toString("base64url");
  const { error } = await supabase.from("organization_invites").insert({
    organization_id: organizationId,
    email: parsedEmail.data,
    role: parsedRole.data,
    token_hash: createHash("sha256").update(token, "utf8").digest("hex"),
    invited_by: user.id,
  });
  if (error) {
    if (error.code === "23505") return { ok: false, error: "alreadyInvited" };
    if (error.code === "42501") return { ok: false, error: "notAllowed" };
    return { ok: false, error: "failed" };
  }

  const locale = isAppLocale(org.default_locale) ? org.default_locale : "am";
  const link = `${siteUrl()}/${locale}/invite/${token}`;
  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle();
  const result = await sendEmail({
    to: parsedEmail.data,
    ...inviteEmail({ church: org.name, inviter: profile?.display_name || user.email, link }),
  });
  revalidatePath("/[locale]/church/[slug]/members", "page");
  return { ok: true, link, emailed: result.sent };
}

export async function revokeInviteAction(inviteId: string): Promise<{ ok: boolean }> {
  if (!uuid.safeParse(inviteId).success || !(await getCurrentUser())) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", inviteId)
    .select("id");
  revalidatePath("/[locale]/church/[slug]/members", "page");
  return { ok: !error && Boolean(data?.length) };
}

const ROLE_ERRORS: Record<string, string> = {
  last_owner_protected: "church.errors.lastOwner",
  self_promotion_forbidden: "church.errors.selfPromotion",
  owner_change_requires_owner: "church.errors.ownerOnly",
};

function roleError(message: string | undefined): string {
  const key = Object.keys(ROLE_ERRORS).find((k) => message?.includes(k));
  return key ? ROLE_ERRORS[key]! : "church.errors.notAllowed";
}

export async function changeRoleAction(
  organizationId: string,
  userId: string,
  role: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const parsedRole = z.enum(["owner", ...ROLES]).safeParse(role);
  if (
    !uuid.safeParse(organizationId).success ||
    !uuid.safeParse(userId).success ||
    !parsedRole.success ||
    !(await getCurrentUser())
  ) {
    return { ok: false, message: "common.errors.generic" };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_members")
    .update({ role: parsedRole.data })
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .select("id");
  if (error || !data?.length) return { ok: false, message: roleError(error?.message) };
  revalidatePath("/[locale]/church/[slug]/members", "page");
  return { ok: true };
}

export async function removeMemberAction(
  organizationId: string,
  userId: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const user = await getCurrentUser();
  if (!user || !uuid.safeParse(organizationId).success || !uuid.safeParse(userId).success)
    return { ok: false, message: "common.errors.generic" };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_members")
    .delete()
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .select("id");
  if (error || !data?.length) return { ok: false, message: roleError(error?.message) };
  if (userId === user.id) (await cookies()).delete(WORKSPACE_COOKIE);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function acceptInviteAction(
  token: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!(await getCurrentUser()) || typeof token !== "string")
    return { ok: false, message: "common.errors.generic" };
  const supabase = await createClient();
  const { data: orgId, error } = await supabase.rpc("accept_invite", { p_token: token });
  if (error || !orgId) {
    const map: Record<string, string> = {
      invite_email_mismatch: "invite.errors.emailMismatch",
      invite_expired: "invite.errors.expired",
      invite_already_used: "invite.errors.used",
      invite_invalid: "invite.errors.invalid",
      email_not_confirmed: "invite.errors.unconfirmed",
    };
    const key = Object.keys(map).find((k) => error?.message.includes(k));
    return { ok: false, message: key ? map[key]! : "common.errors.generic" };
  }
  await rememberWorkspace(orgId);
  revalidatePath("/", "layout");
  return { ok: true };
}
