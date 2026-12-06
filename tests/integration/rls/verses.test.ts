/**
 * Sermon verses (step 1): verse lists and their verses — who reads and writes them, atomic
 * saves, conflicts, copies and deletes. Verse text is placeholder wording (no Bible text).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Json } from "@/lib/supabase/database.types";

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

type Row = { [key: string]: Json };

const verse = (n: number, extra: Row = {}): Row => ({
  id: crypto.randomUUID(),
  reference: `ሮሜ 5፥${n}`,
  verse_number: n,
  text: `የማሳያ ጥቅስ ቁጥር ${n}።`,
  break_before: "auto",
  ...extra,
});

const listPayload = (
  orgId: string,
  items: Row[] = [verse(1), verse(2), verse(3)],
  extra: Row = {},
) => ({
  id: crypto.randomUUID(),
  organization_id: orgId,
  title: "የእሁድ ስብከት – ተስፋ",
  slide_mode: "auto",
  verses_per_slide: 2,
  items,
  ...extra,
});

const texts = async (user: TestUser, listId: string) =>
  (
    await user.client
      .from("verse_list_items")
      .select("text")
      .eq("list_id", listId)
      .order("sort_order")
  ).data?.map((v) => v.text);

beforeAll(async () => {
  [owner, leader, operator, member, outsider] = await Promise.all([
    createTestUser("vl-owner"),
    createTestUser("vl-leader"),
    createTestUser("vl-operator"),
    createTestUser("vl-member"),
    createTestUser("vl-outsider"),
  ]);
  churchA = await createChurch(owner, "Verses Church A");
  churchB = await createChurch(outsider, "Verses Church B");
  await Promise.all([
    addMember(churchA, leader, "worship_leader"),
    addMember(churchA, operator, "operator"),
    addMember(churchA, member, "member"),
  ]);
});

afterAll(async () => {
  await cleanup();
});

describe("verse lists", () => {
  it("owners and worship leaders create lists; operators and members cannot", async () => {
    for (const editor of [owner, leader]) {
      const { error } = await editor.client.rpc("save_verse_list", {
        p_list: listPayload(churchA),
      });
      expect(error, editor.email).toBeNull();
    }
    for (const reader of [operator, member]) {
      const { error } = await reader.client.rpc("save_verse_list", {
        p_list: listPayload(churchA),
      });
      expect(error?.code, reader.email).toBe("42501");
    }
  });

  it("every member reads a list and its verses in order; outsiders and anon see nothing", async () => {
    const list = listPayload(churchA);
    expect((await leader.client.rpc("save_verse_list", { p_list: list })).error).toBeNull();
    for (const user of [owner, leader, operator, member])
      expect(await texts(user, list.id), user.email).toEqual([
        "የማሳያ ጥቅስ ቁጥር 1።",
        "የማሳያ ጥቅስ ቁጥር 2።",
        "የማሳያ ጥቅስ ቁጥር 3።",
      ]);
    expect((await outsider.client.from("verse_lists").select("id").eq("id", list.id)).data).toEqual(
      [],
    );
    expect(await texts(outsider, list.id)).toEqual([]);
    expect((await anonClient().from("verse_lists").select("id")).error?.code).toBe("42501");
    expect((await anonClient().from("verse_list_items").select("id")).error?.code).toBe("42501");
  });

  it("saves reorders, edits and deletions atomically", async () => {
    const [v1, v2, v3] = [verse(1), verse(2), verse(3)];
    const list = listPayload(churchA, [v1, v2, v3]);
    await leader.client.rpc("save_verse_list", { p_list: list });
    const edited = {
      ...list,
      items: [v3, { ...v1, text: "  የተስተካከለ ቁጥር 1።  ", break_before: "before" }],
    };
    expect((await leader.client.rpc("save_verse_list", { p_list: edited })).error).toBeNull();
    const { data } = await member.client
      .from("verse_list_items")
      .select("id, text, verse_number, break_before")
      .eq("list_id", list.id)
      .order("sort_order");
    expect(data).toEqual([
      { id: v3.id, text: "የማሳያ ጥቅስ ቁጥር 3።", verse_number: 3, break_before: "auto" },
      { id: v1.id, text: "የተስተካከለ ቁጥር 1።", verse_number: 1, break_before: "before" },
    ]);
  });

  it("keeps any number of verses (here 40) and refuses more than 500", async () => {
    const many = Array.from({ length: 40 }, (_, i) => verse(i + 1));
    const list = listPayload(churchA, many);
    expect((await leader.client.rpc("save_verse_list", { p_list: list })).error).toBeNull();
    expect(await texts(member, list.id)).toHaveLength(40);
    const tooMany = listPayload(
      churchA,
      Array.from({ length: 501 }, (_, i) => verse((i % 999) + 1)),
    );
    expect(
      (await leader.client.rpc("save_verse_list", { p_list: tooMany })).error?.message,
    ).toMatch(/invalid_verse_list/);
  });

  it("refuses empty verses, bad slide settings and verse numbers out of range", async () => {
    for (const bad of [
      listPayload(churchA, [verse(1, { text: "   " })]),
      listPayload(churchA, [verse(1, { break_before: "sideways" })]),
      listPayload(churchA, [verse(1, { verse_number: 0 })]),
      listPayload(churchA, [], { verses_per_slide: 7 }),
      listPayload(churchA, [], { slide_mode: "random" }),
      listPayload(churchA, [], { title: "  " }),
    ]) {
      const { error } = await leader.client.rpc("save_verse_list", { p_list: bad });
      expect(error?.code, JSON.stringify(bad).slice(0, 120)).toBe("23514");
    }
  });

  it("outsiders can't write into another church or take over its verses", async () => {
    expect(
      (await outsider.client.rpc("save_verse_list", { p_list: listPayload(churchA) })).error?.code,
    ).toBe("42501");
    // Reusing another church's verse id in your own list doesn't move or change that verse.
    const v = verse(1);
    const theirs = listPayload(churchA, [v]);
    await leader.client.rpc("save_verse_list", { p_list: theirs });
    const mine = listPayload(churchB, [{ ...v, text: "ተቀየረ" }]);
    await outsider.client.rpc("save_verse_list", { p_list: mine });
    expect(await texts(leader, theirs.id)).toEqual(["የማሳያ ጥቅስ ቁጥር 1።"]);
  });

  it("warns about conflicting edits (last write wins only when forced)", async () => {
    const list = listPayload(churchA);
    const first = await leader.client.rpc("save_verse_list", { p_list: list });
    const startedAt = (first.data as { updated_at: string }).updated_at;
    await owner.client.rpc("save_verse_list", {
      p_list: { ...list, title: "Owner's edit" },
      p_expected_updated_at: startedAt,
    });
    const stale = await leader.client.rpc("save_verse_list", {
      p_list: { ...list, title: "Leader's edit" },
      p_expected_updated_at: startedAt,
    });
    expect(stale.error?.message).toMatch(/verse_list_conflict/);
    const forced = await leader.client.rpc("save_verse_list", {
      p_list: { ...list, title: "Leader's edit" },
      p_expected_updated_at: startedAt,
      p_force: true,
    });
    expect(forced.error).toBeNull();
  });

  it("copies a list with its verses and slide settings", async () => {
    const list = listPayload(churchA, [verse(4), verse(5)], {
      slide_mode: "fixed",
      verses_per_slide: 1,
    });
    await leader.client.rpc("save_verse_list", { p_list: list });
    const { data: copyId, error } = await leader.client.rpc("copy_verse_list", {
      p_list_id: list.id,
      p_title: "የእሁድ ስብከት – ተስፋ (ቅጂ)",
    });
    expect(error).toBeNull();
    const { data: copy } = await member.client
      .from("verse_lists")
      .select("title, slide_mode, verses_per_slide, organization_id")
      .eq("id", copyId!)
      .single();
    expect(copy).toEqual({
      title: "የእሁድ ስብከት – ተስፋ (ቅጂ)",
      slide_mode: "fixed",
      verses_per_slide: 1,
      organization_id: churchA,
    });
    expect(await texts(member, copyId!)).toEqual(["የማሳያ ጥቅስ ቁጥር 4።", "የማሳያ ጥቅስ ቁጥር 5።"]);
    // Operators can't copy (they can't create lists).
    expect((await operator.client.rpc("copy_verse_list", { p_list_id: list.id })).error?.code).toBe(
      "42501",
    );
    // Outsiders can't even see the list to copy it.
    expect(
      (await outsider.client.rpc("copy_verse_list", { p_list_id: list.id })).error?.message,
    ).toMatch(/verse_list_not_found/);
  });

  it("only editors delete a list; it then disappears for everyone", async () => {
    const list = listPayload(churchA);
    await leader.client.rpc("save_verse_list", { p_list: list });
    expect((await member.client.rpc("delete_verse_list", { p_list_id: list.id })).error?.code).toBe(
      "42501",
    );
    expect(
      (await outsider.client.rpc("delete_verse_list", { p_list_id: list.id })).error?.code,
    ).toBe("42501");
    expect((await leader.client.rpc("delete_verse_list", { p_list_id: list.id })).error).toBeNull();
    for (const user of [owner, member])
      expect((await user.client.from("verse_lists").select("id").eq("id", list.id)).data).toEqual(
        [],
      );
    // Kept (soft-deleted) for the platform, not shown to the church.
    const { data } = await adminClient()
      .from("verse_lists")
      .select("deleted_at")
      .eq("id", list.id)
      .single();
    expect(data?.deleted_at).not.toBeNull();
  });
});

describe("verse lists in services (step 4)", () => {
  const service = (orgId: string, items: Row[]) => ({
    id: crypto.randomUUID(),
    organization_id: orgId,
    title: "የእሁድ አገልግሎት",
    service_date: "2026-12-06",
    notes: "",
    status: "draft",
    items: items.map((i): Row & { id: string } => ({ id: crypto.randomUUID(), ...i })),
  });
  const saveList = async (orgId: string, by: TestUser) => {
    const list = listPayload(orgId);
    expect((await by.client.rpc("save_verse_list", { p_list: list })).error).toBeNull();
    return list.id;
  };
  const save = (by: TestUser, payload: ReturnType<typeof service>) =>
    by.client.rpc("save_service", { p_service: payload as unknown as Json });

  it("a verse list goes into the service order between other items; every member sees it", async () => {
    const listId = await saveList(churchA, leader);
    const plan = service(churchA, [
      { kind: "blank" },
      { kind: "verses", verse_list_id: listId },
      { kind: "announcement", custom_content: { title: "ማስታወቂያ", text: "", reference: "" } },
    ]);
    expect((await save(leader, plan)).error).toBeNull();
    for (const user of [owner, operator, member]) {
      const { data } = await user.client
        .from("service_items")
        .select("kind, verse_list_id, verse_lists(title)")
        .eq("service_id", plan.id)
        .order("sort_order");
      expect(data?.map((i) => i.kind)).toEqual(["blank", "verses", "announcement"]);
      expect(data?.[1]).toMatchObject({
        verse_list_id: listId,
        verse_lists: { title: "የእሁድ ስብከት – ተስፋ" },
      });
    }
    // Outsiders see neither the service nor the list.
    expect(
      (await outsider.client.from("service_items").select("id").eq("service_id", plan.id)).data,
    ).toEqual([]);
  });

  it("refuses a missing list, another church's list, and a list on another kind of item", async () => {
    const own = await saveList(churchA, leader);
    const theirs = await saveList(churchB, outsider);
    const noList = await save(leader, service(churchA, [{ kind: "verses" }]));
    expect(noList.error?.message).toMatch(/verse_list_required/);
    const foreign = await save(
      leader,
      service(churchA, [{ kind: "verses", verse_list_id: theirs }]),
    );
    expect(foreign.error?.message).toMatch(/verse_list_not_allowed/);
    const wrongKind = await save(leader, service(churchA, [{ kind: "blank", verse_list_id: own }]));
    expect(wrongKind.error?.message).toMatch(/verse_list_not_allowed/);
    // Operators present but don't plan.
    const byOperator = await save(
      operator,
      service(churchA, [{ kind: "verses", verse_list_id: own }]),
    );
    expect(byOperator.error).not.toBeNull();
  });

  it("a list deleted after planning stays in the saved service but can't be chosen again", async () => {
    const listId = await saveList(churchA, leader);
    const itemId = crypto.randomUUID();
    const plan = service(churchA, []);
    plan.items = [{ id: itemId, kind: "verses", verse_list_id: listId }];
    expect((await save(leader, plan)).error).toBeNull();
    expect((await leader.client.rpc("delete_verse_list", { p_list_id: listId })).error).toBeNull();

    // Saving the service again (e.g. a new title) keeps working.
    const { data: current } = await leader.client
      .from("services")
      .select("updated_at")
      .eq("id", plan.id)
      .single();
    const resave = await leader.client.rpc("save_service", {
      p_service: { ...plan, title: "ሌላ ርዕስ" } as unknown as Json,
      p_expected_updated_at: current!.updated_at,
    });
    expect(resave.error).toBeNull();
    // A new item can't pick the deleted list.
    const again = await save(leader, {
      ...plan,
      items: [...plan.items, { id: crypto.randomUUID(), kind: "verses", verse_list_id: listId }],
    });
    expect(again.error?.message).toMatch(/verse_list_not_allowed/);

    // "Copy last Sunday" leaves the deleted list out.
    const { data: copyId } = await leader.client.rpc("copy_service", { p_service_id: plan.id });
    const { data: copied } = await leader.client
      .from("service_items")
      .select("id")
      .eq("service_id", copyId!);
    expect(copied).toEqual([]);
  });

  it("copying a service keeps its verse lists; removing a list for good clears the link", async () => {
    const listId = await saveList(churchA, leader);
    const plan = service(churchA, [{ kind: "verses", verse_list_id: listId }]);
    expect((await save(leader, plan)).error).toBeNull();
    const { data: copyId } = await leader.client.rpc("copy_service", { p_service_id: plan.id });
    const { data: copied } = await member.client
      .from("service_items")
      .select("kind, verse_list_id")
      .eq("service_id", copyId!);
    expect(copied).toEqual([{ kind: "verses", verse_list_id: listId }]);

    // The platform removing the list for good (not something churches can do) leaves the
    // service items without a list instead of failing.
    expect((await adminClient().from("verse_lists").delete().eq("id", listId)).error).toBeNull();
    const { data: left } = await adminClient()
      .from("service_items")
      .select("kind, verse_list_id")
      .in("service_id", [plan.id, copyId!]);
    expect(left).toEqual([
      { kind: "verses", verse_list_id: null },
      { kind: "verses", verse_list_id: null },
    ]);
  });
});
