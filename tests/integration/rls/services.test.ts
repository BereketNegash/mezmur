/**
 * M3: churches, invites preview, services and service items (Spec §6, §9.3, §9.4).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  addMember,
  adminClient,
  anonClient,
  cleanup,
  createChurch,
  createTestUser,
  DEMO,
  newInviteToken,
  roleOf,
  saveSong,
  songPayload,
  type TestUser,
} from "../helpers";

let owner: TestUser;
let leader: TestUser;
let operator: TestUser;
let member: TestUser;
let outsider: TestUser;
let churchA: string;
let churchB: string;
let songA: string;
let songB: string;

const servicePayload = (
  orgId: string,
  items: Record<string, unknown>[] = [],
  extra: Record<string, unknown> = {},
) => ({
  id: crypto.randomUUID(),
  organization_id: orgId,
  title: "የእሁድ አገልግሎት",
  service_date: "2026-12-06",
  notes: "",
  status: "draft",
  items: items.map((i) => ({ id: crypto.randomUUID(), ...i })),
  ...extra,
});

beforeAll(async () => {
  [owner, leader, operator, member, outsider] = await Promise.all([
    createTestUser("v-owner"),
    createTestUser("v-leader"),
    createTestUser("v-operator"),
    createTestUser("v-member"),
    createTestUser("v-outsider"),
  ]);
  churchA = await createChurch(owner, "Service Church A");
  churchB = await createChurch(outsider, "Service Church B");
  await Promise.all([
    addMember(churchA, leader, "worship_leader"),
    addMember(churchA, operator, "operator"),
    addMember(churchA, member, "member"),
  ]);
  const a = songPayload(churchA);
  const b = songPayload(churchB);
  await saveSong(leader.client, a);
  await saveSong(outsider.client, b);
  songA = a.id;
  songB = b.id;
});

afterAll(async () => {
  await cleanup();
});

describe("create_church", () => {
  it("creates a church with the caller as owner", async () => {
    const { data: id, error } = await member.client.rpc("create_church", {
      p_name: "  ቤተ ክርስቲያን  ",
      p_city: "Addis Ababa",
    });
    expect(error).toBeNull();
    expect(await roleOf(id!, member.id)).toBe("owner");
    const { data } = await member.client
      .from("organizations")
      .select("name, type, city, slug")
      .eq("id", id!)
      .single();
    expect(data).toMatchObject({ name: "ቤተ ክርስቲያን", type: "church", city: "Addis Ababa" });
    expect(data?.slug).toMatch(/^c-[0-9a-f]{10}$/);
    await adminClient().from("organizations").delete().eq("id", id!);
  });

  it("rejects anon and empty names", async () => {
    expect((await anonClient().rpc("create_church", { p_name: "x" })).error).not.toBeNull();
    expect((await member.client.rpc("create_church", { p_name: "   " })).error?.message).toMatch(
      /invalid_name/,
    );
  });
});

describe("invite_preview", () => {
  it("shows the church name and role for a valid token only", async () => {
    const { token, hash } = newInviteToken();
    await adminClient().from("organization_invites").insert({
      organization_id: churchA,
      email: "preview@example.test",
      role: "operator",
      token_hash: hash,
      invited_by: owner.id,
    });
    const { data } = await anonClient().rpc("invite_preview", { p_token: token });
    expect(data).toEqual([
      {
        organization_name: "Service Church A",
        role: "operator",
        email: "preview@example.test",
        status: "open",
      },
    ]);
    expect(
      (await anonClient().rpc("invite_preview", { p_token: newInviteToken().token })).data,
    ).toEqual([]);
    expect((await anonClient().rpc("invite_preview", { p_token: "short" })).data).toEqual([]);
  });
});

describe("services", () => {
  it("planners (owner, worship leader) create services; operators and members cannot", async () => {
    for (const planner of [owner, leader]) {
      const { error } = await planner.client.rpc("save_service", {
        p_service: servicePayload(churchA),
      });
      expect(error, planner.email).toBeNull();
    }
    for (const reader of [operator, member]) {
      const { error } = await reader.client.rpc("save_service", {
        p_service: servicePayload(churchA),
      });
      expect(error?.code, reader.email).toBe("42501");
    }
  });

  it("every member reads services and items; outsiders and anon see nothing", async () => {
    const service = servicePayload(churchA, [{ kind: "song", song_id: songA }, { kind: "blank" }]);
    expect((await leader.client.rpc("save_service", { p_service: service })).error).toBeNull();
    for (const user of [owner, leader, operator, member]) {
      const { data } = await user.client
        .from("service_items")
        .select("kind")
        .eq("service_id", service.id)
        .order("sort_order");
      expect(
        data?.map((i) => i.kind),
        user.email,
      ).toEqual(["song", "blank"]);
    }
    expect((await outsider.client.from("services").select("id").eq("id", service.id)).data).toEqual(
      [],
    );
    expect(
      (await outsider.client.from("service_items").select("id").eq("service_id", service.id)).data,
    ).toEqual([]);
    expect((await anonClient().from("services").select("id")).error?.code).toBe("42501");
  });

  it("can use the church's own songs and approved public songs, never another church's", async () => {
    const ok = servicePayload(churchA, [
      { kind: "song", song_id: songA },
      { kind: "song", song_id: DEMO.song1 },
    ]);
    expect((await leader.client.rpc("save_service", { p_service: ok })).error).toBeNull();
    const bad = servicePayload(churchA, [{ kind: "song", song_id: songB }]);
    expect((await leader.client.rpc("save_service", { p_service: bad })).error?.message).toMatch(
      /song_not_allowed/,
    );
  });

  it("checks sections and arrangements belong to the song", async () => {
    const { data: otherSection } = await adminClient()
      .from("song_sections")
      .select("id")
      .eq("song_id", DEMO.song2)
      .limit(1)
      .single();
    const bad = servicePayload(churchA, [
      { kind: "song", song_id: songA, section_id: otherSection!.id },
    ]);
    expect((await leader.client.rpc("save_service", { p_service: bad })).error?.message).toMatch(
      /section_not_allowed/,
    );
    const noSong = servicePayload(churchA, [{ kind: "song" }]);
    expect((await leader.client.rpc("save_service", { p_service: noSong })).error?.message).toMatch(
      /song_required/,
    );
  });

  it("outsiders cannot write into another church", async () => {
    expect(
      (await outsider.client.rpc("save_service", { p_service: servicePayload(churchA) })).error
        ?.code,
    ).toBe("42501");
  });

  it("warns about conflicting edits (last write wins only when forced)", async () => {
    const service = servicePayload(churchA, [{ kind: "blank" }]);
    const first = await leader.client.rpc("save_service", { p_service: service });
    const startedAt = (first.data as { updated_at: string }).updated_at;
    // Someone else saves in between.
    await owner.client.rpc("save_service", {
      p_service: { ...service, title: "Owner's edit" },
      p_expected_updated_at: startedAt,
    });
    const stale = await leader.client.rpc("save_service", {
      p_service: { ...service, title: "Leader's edit" },
      p_expected_updated_at: startedAt,
    });
    expect(stale.error?.message).toMatch(/service_conflict/);
    const forced = await leader.client.rpc("save_service", {
      p_service: { ...service, title: "Leader's edit" },
      p_expected_updated_at: startedAt,
      p_force: true,
    });
    expect(forced.error).toBeNull();
    const { data } = await member.client
      .from("services")
      .select("title")
      .eq("id", service.id)
      .single();
    expect(data?.title).toBe("Leader's edit");
  });

  it("copies a service (copy last Sunday) as a new draft", async () => {
    const service = servicePayload(
      churchA,
      [
        { kind: "song", song_id: songA },
        { kind: "custom", custom_content: { title: "Welcome", text: "እንኳን ደህና መጡ" } },
      ],
      { status: "ready" },
    );
    await leader.client.rpc("save_service", { p_service: service });
    const { data: copyId, error } = await leader.client.rpc("copy_service", {
      p_service_id: service.id,
      p_date: "2026-12-13",
    });
    expect(error).toBeNull();
    const { data: copy } = await leader.client
      .from("services")
      .select("title, status, service_date")
      .eq("id", copyId!)
      .single();
    expect(copy).toEqual({ title: "የእሁድ አገልግሎት", status: "draft", service_date: "2026-12-13" });
    const { data: items } = await leader.client
      .from("service_items")
      .select("kind, custom_content")
      .eq("service_id", copyId!)
      .order("sort_order");
    expect(items).toEqual([
      { kind: "song", custom_content: {} },
      { kind: "custom", custom_content: { title: "Welcome", text: "እንኳን ደህና መጡ" } },
    ]);
    expect(
      (await operator.client.rpc("copy_service", { p_service_id: service.id })).error?.code,
    ).toBe("42501");
  });

  it("soft-deletes for planners only", async () => {
    const service = servicePayload(churchA);
    await leader.client.rpc("save_service", { p_service: service });
    expect(
      (await operator.client.rpc("delete_service", { p_service_id: service.id })).error?.code,
    ).toBe("42501");
    expect(
      (await leader.client.rpc("delete_service", { p_service_id: service.id })).error,
    ).toBeNull();
    expect((await member.client.from("services").select("id").eq("id", service.id)).data).toEqual(
      [],
    );
  });
});
