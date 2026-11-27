/**
 * RLS tests for the M0 identity and tenancy tables (Spec §6, §11).
 *
 * For each table: anon is blocked, an outsider is blocked, a member can read, only the
 * right roles can write, and cross-tenant access fails.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  addMember,
  adminClient,
  anonClient,
  cleanup,
  createChurch,
  createTestUser,
  newInviteToken,
  roleOf,
  type TestUser,
} from "../helpers";

let owner: TestUser; // owner of church A
let admin: TestUser; // admin of church A
let leader: TestUser; // worship_leader of church A
let member: TestUser; // member of church A
let outsider: TestUser; // owns church B only
let churchA: string;
let churchB: string;

beforeAll(async () => {
  [owner, admin, leader, member, outsider] = await Promise.all([
    createTestUser("owner"),
    createTestUser("admin"),
    createTestUser("leader"),
    createTestUser("member"),
    createTestUser("outsider"),
  ]);
  churchA = await createChurch(owner, "Church A");
  churchB = await createChurch(outsider, "Church B");
  await addMember(churchA, admin, "admin");
  await addMember(churchA, leader, "worship_leader");
  await addMember(churchA, member, "member");
});

afterAll(async () => {
  await cleanup();
});

describe("sign-up bootstrap", () => {
  it("creates a profile, a personal organization and an owner membership", async () => {
    const { data: profile } = await member.client
      .from("profiles")
      .select("id, display_name, preferred_locale")
      .eq("id", member.id)
      .single();
    expect(profile).toMatchObject({
      id: member.id,
      display_name: "Test member",
      preferred_locale: "am",
    });

    const { data: org } = await member.client
      .from("organizations")
      .select("id, type, slug")
      .eq("id", member.personalOrgId)
      .single();
    expect(org?.type).toBe("personal");
    expect(org?.slug).toBe(`u-${member.id.replaceAll("-", "")}`);
    expect(await roleOf(member.personalOrgId, member.id)).toBe("owner");
  });
});

describe("profiles", () => {
  it("anon is blocked", async () => {
    const { data, error } = await anonClient().from("profiles").select("id");
    expect(error?.code).toBe("42501");
    expect(data).toBeNull();
  });

  it("a user reads their own profile", async () => {
    const { data } = await outsider.client.from("profiles").select("id").eq("id", outsider.id);
    expect(data).toHaveLength(1);
  });

  it("co-members can read each other's profiles", async () => {
    const { data } = await member.client.from("profiles").select("id").eq("id", owner.id);
    expect(data).toHaveLength(1);
  });

  it("an outsider cannot read profiles of people they share no organization with", async () => {
    const { data } = await outsider.client
      .from("profiles")
      .select("id")
      .in("id", [owner.id, member.id, admin.id]);
    expect(data).toEqual([]);
  });

  it("a user can update their own profile", async () => {
    const { data, error } = await member.client
      .from("profiles")
      .update({ display_name: "Renamed ስም", preferred_locale: "en" })
      .eq("id", member.id)
      .select("display_name, preferred_locale");
    expect(error).toBeNull();
    expect(data).toEqual([{ display_name: "Renamed ስም", preferred_locale: "en" }]);
  });

  it("a user cannot update someone else's profile, even a co-member's", async () => {
    const { data } = await owner.client
      .from("profiles")
      .update({ display_name: "Hijacked" })
      .eq("id", member.id)
      .select("id");
    expect(data).toEqual([]);
  });

  it("profiles cannot be inserted or deleted through the API", async () => {
    const insert = await member.client.from("profiles").insert({ id: member.id });
    expect(insert.error?.code).toBe("42501");
    const del = await member.client.from("profiles").delete().eq("id", member.id);
    expect(del.error?.code).toBe("42501");
  });
});

describe("organizations", () => {
  it("anon is blocked", async () => {
    const { error } = await anonClient().from("organizations").select("id");
    expect(error?.code).toBe("42501");
  });

  it("members can read their organization", async () => {
    const { data } = await member.client.from("organizations").select("id").eq("id", churchA);
    expect(data).toHaveLength(1);
  });

  it("an outsider cannot read another tenant's organization", async () => {
    const { data } = await outsider.client
      .from("organizations")
      .select("id")
      .in("id", [churchA, owner.personalOrgId]);
    expect(data).toEqual([]);
  });

  it("each user only sees organizations they belong to", async () => {
    const { data } = await member.client.from("organizations").select("id");
    expect(data?.map((o) => o.id).sort()).toEqual([churchA, member.personalOrgId].sort());
  });

  it("a plain member and a worship leader cannot update the organization", async () => {
    for (const user of [member, leader]) {
      const { data } = await user.client
        .from("organizations")
        .update({ description: "nope" })
        .eq("id", churchA)
        .select("id");
      expect(data).toEqual([]);
    }
  });

  it("owners and admins can update organization settings", async () => {
    for (const [user, city] of [
      [owner, "Addis Ababa"],
      [admin, "Asmara"],
    ] as const) {
      const { data, error } = await user.client
        .from("organizations")
        .update({ city })
        .eq("id", churchA)
        .select("city");
      expect(error).toBeNull();
      expect(data).toEqual([{ city }]);
    }
  });

  it("cross-tenant updates fail", async () => {
    const { data } = await owner.client
      .from("organizations")
      .update({ name: "Taken over" })
      .eq("id", churchB)
      .select("id");
    expect(data).toEqual([]);
  });

  it("protected columns (type, slug) cannot be changed through the API", async () => {
    const typeChange = await owner.client
      .from("organizations")
      .update({ type: "personal" })
      .eq("id", churchA);
    expect(typeChange.error?.code).toBe("42501");
    const slugChange = await owner.client
      .from("organizations")
      .update({ slug: "stolen-slug" })
      .eq("id", churchA);
    expect(slugChange.error?.code).toBe("42501");
  });

  it("organizations cannot be created or deleted directly", async () => {
    const insert = await member.client
      .from("organizations")
      .insert({ name: "Rogue", slug: "rogue-org", type: "church" });
    expect(insert.error?.code).toBe("42501");
    const del = await owner.client.from("organizations").delete().eq("id", churchA);
    expect(del.error?.code).toBe("42501");
  });
});

describe("organization_members", () => {
  it("anon is blocked", async () => {
    const { error } = await anonClient().from("organization_members").select("id");
    expect(error?.code).toBe("42501");
  });

  it("members can list their co-members", async () => {
    const { data } = await member.client
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", churchA);
    expect(data?.map((m) => m.user_id).sort()).toEqual(
      [owner.id, admin.id, leader.id, member.id].sort(),
    );
  });

  it("an outsider cannot list another tenant's members", async () => {
    const { data } = await outsider.client
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", churchA);
    expect(data).toEqual([]);
  });

  it("nobody can add members directly, not even an owner", async () => {
    const { error } = await owner.client
      .from("organization_members")
      .insert({ organization_id: churchA, user_id: outsider.id, role: "member" });
    expect(error?.code).toBe("42501");
  });

  it("a plain member or worship leader cannot change roles", async () => {
    const byMember = await member.client
      .from("organization_members")
      .update({ role: "admin" })
      .eq("organization_id", churchA)
      .eq("user_id", leader.id)
      .select("id");
    expect(byMember.data).toEqual([]);
    const selfPromote = await leader.client
      .from("organization_members")
      .update({ role: "admin" })
      .eq("organization_id", churchA)
      .eq("user_id", leader.id)
      .select("id");
    expect(selfPromote.data).toEqual([]);
    expect(await roleOf(churchA, leader.id)).toBe("worship_leader");
  });

  it("an admin can change a member's role", async () => {
    const { error } = await admin.client
      .from("organization_members")
      .update({ role: "operator" })
      .eq("organization_id", churchA)
      .eq("user_id", member.id);
    expect(error).toBeNull();
    expect(await roleOf(churchA, member.id)).toBe("operator");
    await adminClient()
      .from("organization_members")
      .update({ role: "member" })
      .eq("organization_id", churchA)
      .eq("user_id", member.id);
  });

  it("an admin cannot promote themselves", async () => {
    const { error } = await admin.client
      .from("organization_members")
      .update({ role: "owner" })
      .eq("organization_id", churchA)
      .eq("user_id", admin.id);
    expect(error?.message).toMatch(/self_promotion_forbidden|owner_change_requires_owner/);
    expect(await roleOf(churchA, admin.id)).toBe("admin");
  });

  it("an admin cannot grant owner or demote an owner", async () => {
    const grant = await admin.client
      .from("organization_members")
      .update({ role: "owner" })
      .eq("organization_id", churchA)
      .eq("user_id", leader.id);
    expect(grant.error?.message).toMatch(/owner_change_requires_owner/);
    const demote = await admin.client
      .from("organization_members")
      .update({ role: "member" })
      .eq("organization_id", churchA)
      .eq("user_id", owner.id);
    expect(demote.error?.message).toMatch(/owner_change_requires_owner/);
    expect(await roleOf(churchA, owner.id)).toBe("owner");
  });

  it("the last owner cannot demote themselves or leave", async () => {
    const demote = await owner.client
      .from("organization_members")
      .update({ role: "admin" })
      .eq("organization_id", churchA)
      .eq("user_id", owner.id);
    expect(demote.error?.message).toMatch(/last_owner_protected/);
    const leave = await owner.client
      .from("organization_members")
      .delete()
      .eq("organization_id", churchA)
      .eq("user_id", owner.id);
    expect(leave.error?.message).toMatch(/last_owner_protected/);
    expect(await roleOf(churchA, owner.id)).toBe("owner");
  });

  it("last-owner protection also applies to server credentials", async () => {
    const { error } = await adminClient()
      .from("organization_members")
      .update({ role: "member" })
      .eq("organization_id", churchA)
      .eq("user_id", owner.id);
    expect(error?.message).toMatch(/last_owner_protected/);
  });

  it("the last owner of a personal workspace cannot leave it", async () => {
    const { error } = await member.client
      .from("organization_members")
      .delete()
      .eq("organization_id", member.personalOrgId)
      .eq("user_id", member.id);
    expect(error?.message).toMatch(/last_owner_protected/);
  });

  it("an owner can hand over ownership and step down when another owner exists", async () => {
    const promote = await owner.client
      .from("organization_members")
      .update({ role: "owner" })
      .eq("organization_id", churchA)
      .eq("user_id", admin.id);
    expect(promote.error).toBeNull();
    const stepDown = await owner.client
      .from("organization_members")
      .update({ role: "admin" })
      .eq("organization_id", churchA)
      .eq("user_id", owner.id);
    expect(stepDown.error).toBeNull();
    expect(await roleOf(churchA, owner.id)).toBe("admin");
    // Restore: the new owner promotes the original owner back, then steps down.
    await admin.client
      .from("organization_members")
      .update({ role: "owner" })
      .eq("organization_id", churchA)
      .eq("user_id", owner.id);
    await admin.client
      .from("organization_members")
      .update({ role: "admin" })
      .eq("organization_id", churchA)
      .eq("user_id", admin.id);
    expect(await roleOf(churchA, owner.id)).toBe("owner");
    expect(await roleOf(churchA, admin.id)).toBe("admin");
  });

  it("a member cannot remove someone else", async () => {
    const { data } = await member.client
      .from("organization_members")
      .delete()
      .eq("organization_id", churchA)
      .eq("user_id", leader.id)
      .select("id");
    // RLS hides the row from the delete, so nothing is removed.
    expect(data).toEqual([]);
    expect(await roleOf(churchA, leader.id)).toBe("worship_leader");
  });

  it("cross-tenant role changes and removals fail", async () => {
    const update = await owner.client
      .from("organization_members")
      .update({ role: "member" })
      .eq("organization_id", churchB)
      .eq("user_id", outsider.id)
      .select("id");
    expect(update.data).toEqual([]);
    const del = await owner.client
      .from("organization_members")
      .delete()
      .eq("organization_id", churchB)
      .select("id");
    expect(del.data).toEqual([]);
    expect(await roleOf(churchB, outsider.id)).toBe("owner");
  });

  it("a member can leave, and an admin can remove a member", async () => {
    const leaver = await createTestUser("leaver");
    const removed = await createTestUser("removed");
    await addMember(churchA, leaver, "musician");
    await addMember(churchA, removed, "member");

    const leave = await leaver.client
      .from("organization_members")
      .delete()
      .eq("organization_id", churchA)
      .eq("user_id", leaver.id);
    expect(leave.error).toBeNull();
    expect(await roleOf(churchA, leaver.id)).toBeNull();

    const remove = await admin.client
      .from("organization_members")
      .delete()
      .eq("organization_id", churchA)
      .eq("user_id", removed.id);
    expect(remove.error).toBeNull();
    expect(await roleOf(churchA, removed.id)).toBeNull();
  });

  it("an admin cannot remove an owner", async () => {
    const { error } = await admin.client
      .from("organization_members")
      .delete()
      .eq("organization_id", churchA)
      .eq("user_id", owner.id);
    expect(error?.message).toMatch(/owner_change_requires_owner/);
    expect(await roleOf(churchA, owner.id)).toBe("owner");
  });
});

describe("organization_invites", () => {
  const inviteRow = (
    orgId: string,
    invitedBy: string,
    email: string,
    role = "member" as const,
  ) => ({
    organization_id: orgId,
    email,
    role,
    token_hash: newInviteToken().hash,
    invited_by: invitedBy,
  });

  it("anon is blocked", async () => {
    const { error } = await anonClient().from("organization_invites").select("id");
    expect(error?.code).toBe("42501");
  });

  it("owners and admins can create invites for a church", async () => {
    for (const user of [owner, admin]) {
      const { error } = await user.client
        .from("organization_invites")
        .insert(inviteRow(churchA, user.id, `invitee-${user.id.slice(0, 6)}@example.test`));
      expect(error).toBeNull();
    }
  });

  it("plain members and worship leaders cannot create invites", async () => {
    for (const user of [member, leader]) {
      const { error } = await user.client
        .from("organization_invites")
        .insert(inviteRow(churchA, user.id, `x-${user.id.slice(0, 6)}@example.test`));
      expect(error?.code).toBe("42501");
    }
  });

  it("invites cannot be created for another tenant or on someone else's behalf", async () => {
    const crossTenant = await owner.client
      .from("organization_invites")
      .insert(inviteRow(churchB, owner.id, "cross@example.test"));
    expect(crossTenant.error?.code).toBe("42501");
    const spoofed = await owner.client
      .from("organization_invites")
      .insert(inviteRow(churchA, admin.id, "spoofed@example.test"));
    expect(spoofed.error?.code).toBe("42501");
  });

  it("personal workspaces cannot have invites", async () => {
    const { error } = await member.client
      .from("organization_invites")
      .insert(inviteRow(member.personalOrgId, member.id, "friend@example.test"));
    expect(error?.code).toBe("42501");
  });

  it("an invite can never grant the owner role", async () => {
    const { error } = await owner.client
      .from("organization_invites")
      .insert({ ...inviteRow(churchA, owner.id, "wannabe@example.test"), role: "owner" });
    expect(error?.code).toBe("23514");
  });

  it("members and outsiders cannot read invites", async () => {
    for (const user of [member, leader, outsider]) {
      const { data } = await user.client
        .from("organization_invites")
        .select("id")
        .eq("organization_id", churchA);
      expect(data).toEqual([]);
    }
    const { data } = await admin.client
      .from("organization_invites")
      .select("id")
      .eq("organization_id", churchA);
    expect(data?.length).toBeGreaterThan(0);
  });

  describe("accept_invite()", () => {
    async function invite(email: string, overrides: Record<string, unknown> = {}) {
      const { token, hash } = newInviteToken();
      const { error } = await adminClient()
        .from("organization_invites")
        .insert({
          organization_id: churchA,
          email,
          role: "operator",
          token_hash: hash,
          invited_by: owner.id,
          ...overrides,
        });
      if (error) throw error;
      return token;
    }

    it("anon cannot call it", async () => {
      const { error } = await anonClient().rpc("accept_invite", { p_token: "x".repeat(43) });
      expect(error).not.toBeNull();
    });

    it("rejects a user whose email doesn't match the invite", async () => {
      const token = await invite("someone-else@example.test");
      const { error } = await outsider.client.rpc("accept_invite", { p_token: token });
      expect(error?.message).toMatch(/invite_email_mismatch/);
      expect(await roleOf(churchA, outsider.id)).toBeNull();
    });

    it("adds the invitee with the invited role, and the token can't be reused", async () => {
      const invitee = await createTestUser("invitee");
      const token = await invite(invitee.email);
      const { data, error } = await invitee.client.rpc("accept_invite", { p_token: token });
      expect(error).toBeNull();
      expect(data).toBe(churchA);
      expect(await roleOf(churchA, invitee.id)).toBe("operator");

      const again = await invitee.client.rpc("accept_invite", { p_token: token });
      expect(again.error?.message).toMatch(/invite_already_used/);
    });

    it("rejects expired, revoked and unknown tokens", async () => {
      const invitee = await createTestUser("late");
      const expired = await invite(invitee.email, {
        expires_at: new Date(Date.now() - 60_000).toISOString(),
      });
      expect(
        (await invitee.client.rpc("accept_invite", { p_token: expired })).error?.message,
      ).toMatch(/invite_expired/);
      await adminClient()
        .from("organization_invites")
        .delete()
        .eq("organization_id", churchA)
        .eq("email", invitee.email);

      const revoked = await invite(invitee.email, { revoked_at: new Date().toISOString() });
      expect(
        (await invitee.client.rpc("accept_invite", { p_token: revoked })).error?.message,
      ).toMatch(/invite_invalid/);

      const unknown = newInviteToken().token;
      expect(
        (await invitee.client.rpc("accept_invite", { p_token: unknown })).error?.message,
      ).toMatch(/invite_invalid/);
      expect(await roleOf(churchA, invitee.id)).toBeNull();
    });
  });
});

describe("platform_admins", () => {
  it("anon is blocked", async () => {
    const { error } = await anonClient().from("platform_admins").select("user_id");
    expect(error?.code).toBe("42501");
  });

  it("users cannot make themselves platform admins", async () => {
    const { error } = await member.client
      .from("platform_admins")
      .insert({ user_id: member.id, is_super_admin: true });
    expect(error?.code).toBe("42501");
  });

  it("users only see their own admin row; user managers see all", async () => {
    const moderator = await createTestUser("moderator");
    const userManager = await createTestUser("usermgr");
    await adminClient()
      .from("platform_admins")
      .insert([
        { user_id: moderator.id, permissions: ["moderate_content"] },
        { user_id: userManager.id, permissions: ["manage_users"] },
      ]);

    const own = await moderator.client.from("platform_admins").select("user_id");
    expect(own.data?.map((r) => r.user_id)).toEqual([moderator.id]);

    const none = await member.client.from("platform_admins").select("user_id");
    expect(none.data).toEqual([]);

    const all = await userManager.client.from("platform_admins").select("user_id");
    expect(all.data?.map((r) => r.user_id).sort()).toEqual(
      expect.arrayContaining([moderator.id, userManager.id]),
    );

    // A content moderator is not an organization manager: tenant isolation still applies.
    const orgs = await moderator.client.from("organizations").select("id").eq("id", churchA);
    expect(orgs.data).toEqual([]);
  });

  it("an organization manager can read every organization", async () => {
    const orgManager = await createTestUser("orgmgr");
    await adminClient()
      .from("platform_admins")
      .insert({ user_id: orgManager.id, permissions: ["manage_organizations"] });
    const { data } = await orgManager.client
      .from("organizations")
      .select("id")
      .in("id", [churchA, churchB]);
    expect(data).toHaveLength(2);
  });

  it("unknown permissions are rejected", async () => {
    const user = await createTestUser("badperm");
    const { error } = await adminClient()
      .from("platform_admins")
      .insert({ user_id: user.id, permissions: ["launch_rockets"] });
    expect(error?.code).toBe("23514");
  });
});

describe("rate_limit_hit()", () => {
  it("cannot be called by anon or signed-in users", async () => {
    const args = { p_key: "test:blocked", p_limit: 5, p_window_seconds: 60 };
    expect((await anonClient().rpc("rate_limit_hit", args)).error).not.toBeNull();
    expect((await member.client.rpc("rate_limit_hit", args)).error).not.toBeNull();
  });

  it("allows up to the limit within a window, then blocks", async () => {
    const key = `test:limit:${crypto.randomUUID()}`;
    const results: boolean[] = [];
    for (let i = 0; i < 4; i += 1) {
      const { data, error } = await adminClient().rpc("rate_limit_hit", {
        p_key: key,
        p_limit: 3,
        p_window_seconds: 3600,
      });
      expect(error).toBeNull();
      results.push(Boolean(data?.[0]?.allowed));
    }
    expect(results).toEqual([true, true, true, false]);
  });
});
