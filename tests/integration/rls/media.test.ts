/**
 * M3: organization themes, uploaded backgrounds, favourites, church default theme, theme per
 * service item and the private `org-media` bucket (Spec §6: tenant isolation for themes and
 * backgrounds; uploads only into the organization's own folder).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  addMember,
  adminClient,
  anonClient,
  cleanup,
  createChurch,
  createTestUser,
  type TestUser,
} from "../helpers";

let owner: TestUser;
let leader: TestUser;
let operator: TestUser;
let member: TestUser;
let outsider: TestUser;
let churchA: string;
let churchB: string;

const settings = { typography: { fontFamily: "sans" }, background: { id: "midnight-blue" } };
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const uploadedPaths: string[] = [];

beforeAll(async () => {
  [owner, leader, operator, member, outsider] = await Promise.all([
    createTestUser("m-owner"),
    createTestUser("m-leader"),
    createTestUser("m-operator"),
    createTestUser("m-member"),
    createTestUser("m-outsider"),
  ]);
  churchA = await createChurch(owner, "Media Church A");
  churchB = await createChurch(outsider, "Media Church B");
  await Promise.all([
    addMember(churchA, leader, "worship_leader"),
    addMember(churchA, operator, "operator"),
    addMember(churchA, member, "member"),
  ]);
});

afterAll(async () => {
  if (uploadedPaths.length) await adminClient().storage.from("org-media").remove(uploadedPaths);
  await cleanup();
});

async function newTheme(user: TestUser, orgId: string, name = "የእሁድ ገጽታ") {
  return user.client
    .from("themes")
    .insert({ organization_id: orgId, name, settings })
    .select("id")
    .single();
}

describe("themes", () => {
  it("presenters (incl. operators) save themes; members and outsiders can't", async () => {
    expect((await newTheme(leader, churchA)).error).toBeNull();
    expect((await newTheme(operator, churchA)).error).toBeNull();
    expect((await newTheme(member, churchA)).error).not.toBeNull();
    expect((await newTheme(outsider, churchA)).error).not.toBeNull();
  });

  it("members read their church's themes; outsiders and anon see none", async () => {
    const { data: theme } = await newTheme(leader, churchA, "ብቻ ለቤተ ክርስቲያን");
    const read = async (u: TestUser) =>
      (await u.client.from("themes").select("id").eq("id", theme!.id)).data ?? [];
    expect(await read(member)).toHaveLength(1);
    expect(await read(outsider)).toHaveLength(0);
    const anon = await anonClient().from("themes").select("id").eq("id", theme!.id);
    expect(anon.data ?? []).toHaveLength(0);
  });

  it("outsiders can't change or delete another church's theme", async () => {
    const { data: theme } = await newTheme(leader, churchA);
    await outsider.client.from("themes").update({ name: "hacked" }).eq("id", theme!.id);
    await outsider.client.from("themes").delete().eq("id", theme!.id);
    const { data } = await adminClient().from("themes").select("name").eq("id", theme!.id).single();
    expect(data?.name).toBe("የእሁድ ገጽታ");
  });

  it("rejects settings that aren't an object", async () => {
    const { error } = await leader.client
      .from("themes")
      .insert({ organization_id: churchA, name: "bad", settings: [1, 2] as never });
    expect(error).not.toBeNull();
  });
});

describe("church default theme", () => {
  it("owners set their church's default theme; leaders can't", async () => {
    const { data: theme } = await newTheme(leader, churchA);
    const byLeader = await leader.client
      .from("organizations")
      .update({ default_theme_id: theme!.id })
      .eq("id", churchA)
      .select("id");
    expect(byLeader.data ?? []).toHaveLength(0);
    const byOwner = await owner.client
      .from("organizations")
      .update({ default_theme_id: theme!.id })
      .eq("id", churchA)
      .select("default_theme_id")
      .single();
    expect(byOwner.data?.default_theme_id).toBe(theme!.id);
  });

  it("a default theme must belong to the same church", async () => {
    const { data: foreign } = await newTheme(outsider, churchB);
    const { error } = await owner.client
      .from("organizations")
      .update({ default_theme_id: foreign!.id })
      .eq("id", churchA);
    expect(error?.message).toContain("theme_not_allowed");
  });
});

describe("theme per service item", () => {
  const service = (orgId: string, themeId: string) => ({
    id: crypto.randomUUID(),
    organization_id: orgId,
    title: "ገጽታ ያለው አገልግሎት",
    service_date: "",
    notes: "",
    status: "draft",
    items: [
      {
        id: crypto.randomUUID(),
        kind: "announcement",
        custom_content: { title: "x", text: "y" },
        theme_override_id: themeId,
      },
    ],
  });

  it("saves and copies an item's theme", async () => {
    const { data: theme } = await newTheme(leader, churchA);
    const payload = service(churchA, theme!.id);
    const { error } = await leader.client.rpc("save_service", { p_service: payload });
    expect(error).toBeNull();
    const { data: item } = await leader.client
      .from("service_items")
      .select("theme_override_id")
      .eq("id", payload.items[0]!.id)
      .single();
    expect(item?.theme_override_id).toBe(theme!.id);

    const { data: copy } = await leader.client.rpc("copy_service", { p_service_id: payload.id });
    const { data: copied } = await leader.client
      .from("service_items")
      .select("theme_override_id")
      .eq("service_id", copy!)
      .single();
    expect(copied?.theme_override_id).toBe(theme!.id);
  });

  it("refuses another church's theme", async () => {
    const { data: foreign } = await newTheme(outsider, churchB);
    const { error } = await leader.client.rpc("save_service", {
      p_service: service(churchA, foreign!.id),
    });
    expect(error?.message).toContain("theme_not_allowed");
  });
});

describe("org-media storage", () => {
  const bucket = (u: TestUser) => u.client.storage.from("org-media");
  const path = (org: string, folder = "backgrounds") =>
    `${org}/${folder}/${crypto.randomUUID()}.png`;

  it("editors upload backgrounds into their own church folder only", async () => {
    const own = path(churchA);
    const ok = await bucket(leader).upload(own, PNG, { contentType: "image/png" });
    expect(ok.error).toBeNull();
    uploadedPaths.push(own);

    const foreign = await bucket(leader).upload(path(churchB), PNG, { contentType: "image/png" });
    expect(foreign.error).not.toBeNull();
    const byOperator = await bucket(operator).upload(path(churchA), PNG, {
      contentType: "image/png",
    });
    expect(byOperator.error).not.toBeNull();
    const elsewhere = await bucket(leader).upload(`${churchA}/other/x.png`, PNG, {
      contentType: "image/png",
    });
    expect(elsewhere.error).not.toBeNull();
  });

  it("only owners and admins upload the logo", async () => {
    const byLeader = await bucket(leader).upload(path(churchA, "logo"), PNG, {
      contentType: "image/png",
    });
    expect(byLeader.error).not.toBeNull();
    const logo = path(churchA, "logo");
    const byOwner = await bucket(owner).upload(logo, PNG, { contentType: "image/png" });
    expect(byOwner.error).toBeNull();
    uploadedPaths.push(logo);
  });

  it("refuses file types outside the allow-list", async () => {
    const { error } = await bucket(leader).upload(
      `${churchA}/backgrounds/${crypto.randomUUID()}.html`,
      new TextEncoder().encode("<script>"),
      { contentType: "text/html" },
    );
    expect(error).not.toBeNull();
  });

  it("members can read their church's files; outsiders and anon can't", async () => {
    const own = path(churchA);
    await bucket(leader).upload(own, PNG, { contentType: "image/png" });
    uploadedPaths.push(own);
    expect((await bucket(member).createSignedUrl(own, 60)).error).toBeNull();
    expect((await bucket(outsider).createSignedUrl(own, 60)).error).not.toBeNull();
    expect(
      (await anonClient().storage.from("org-media").createSignedUrl(own, 60)).error,
    ).not.toBeNull();
    // Private bucket: no public URL works.
    const res = await fetch(
      anonClient().storage.from("org-media").getPublicUrl(own).data.publicUrl,
    );
    expect(res.ok).toBe(false);
  });

  it("outsiders can't delete another church's files", async () => {
    const own = path(churchA);
    await bucket(leader).upload(own, PNG, { contentType: "image/png" });
    uploadedPaths.push(own);
    await bucket(outsider).remove([own]);
    expect((await bucket(member).createSignedUrl(own, 60)).error).toBeNull();
  });
});

describe("background rows and favourites", () => {
  it("background rows are written by the server; members read them, outsiders don't", async () => {
    const storagePath = `${churchA}/backgrounds/${crypto.randomUUID()}.png`;
    const direct = await leader.client.from("backgrounds").insert({
      organization_id: churchA,
      name: "x",
      kind: "image",
      storage_path: storagePath,
      mime_type: "image/png",
      file_size: 10,
    } as never);
    expect(direct.error).not.toBeNull();

    const { data: row } = await adminClient()
      .from("backgrounds")
      .insert({
        organization_id: churchA,
        name: "ሰማይ",
        kind: "image",
        storage_path: storagePath,
        mime_type: "image/png",
        file_size: 10,
      })
      .select("id")
      .single();
    expect(
      (await member.client.from("backgrounds").select("id").eq("id", row!.id)).data,
    ).toHaveLength(1);
    expect(
      (await outsider.client.from("backgrounds").select("id").eq("id", row!.id)).data,
    ).toHaveLength(0);
    // Editors may delete, members may not.
    await member.client.from("backgrounds").delete().eq("id", row!.id);
    expect(
      (await leader.client.from("backgrounds").select("id").eq("id", row!.id)).data,
    ).toHaveLength(1);
    await leader.client.from("backgrounds").delete().eq("id", row!.id);
    expect(
      (await leader.client.from("backgrounds").select("id").eq("id", row!.id)).data,
    ).toHaveLength(0);
  });

  it("a background's file must live in its own church folder", async () => {
    const { error } = await adminClient()
      .from("backgrounds")
      .insert({
        organization_id: churchA,
        name: "x",
        kind: "image",
        storage_path: `${churchB}/backgrounds/x.png`,
        mime_type: "image/png",
        file_size: 10,
      });
    expect(error).not.toBeNull();
  });

  it("presenters star backgrounds for the church; members only read", async () => {
    const star = (u: TestUser, ref: string) =>
      u.client
        .from("background_favorites")
        .insert({ organization_id: churchA, background_ref: ref });
    expect((await star(operator, "golden-glow")).error).toBeNull();
    expect((await star(member, "midnight-blue")).error).not.toBeNull();
    expect((await star(outsider, "midnight-blue")).error).not.toBeNull();
    expect((await star(leader, "not a valid ref!")).error).not.toBeNull();
    const read = await member.client
      .from("background_favorites")
      .select("background_ref")
      .eq("organization_id", churchA);
    expect(read.data?.map((r) => r.background_ref)).toEqual(["golden-glow"]);
    const foreign = await outsider.client
      .from("background_favorites")
      .select("background_ref")
      .eq("organization_id", churchA);
    expect(foreign.data ?? []).toHaveLength(0);
  });
});
