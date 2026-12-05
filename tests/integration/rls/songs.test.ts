/**
 * RLS and behaviour tests for songs and the catalogue (Spec §6, §11).
 * anon blocked from private data, outsiders blocked, members read, only editors write,
 * cross-tenant access fails, nobody can publish through the API.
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
  saveSong,
  songPayload,
  type SongPayload,
  type TestUser,
} from "../helpers";

let owner: TestUser;
let admin: TestUser;
let leader: TestUser;
let operator: TestUser;
let musician: TestUser;
let member: TestUser;
let outsider: TestUser;
let churchA: string;
let churchB: string;
let song: SongPayload;

beforeAll(async () => {
  [owner, admin, leader, operator, musician, member, outsider] = await Promise.all([
    createTestUser("s-owner"),
    createTestUser("s-admin"),
    createTestUser("s-leader"),
    createTestUser("s-operator"),
    createTestUser("s-musician"),
    createTestUser("s-member"),
    createTestUser("s-outsider"),
  ]);
  churchA = await createChurch(owner, "Songs Church A");
  churchB = await createChurch(outsider, "Songs Church B");
  await Promise.all([
    addMember(churchA, admin, "admin"),
    addMember(churchA, leader, "worship_leader"),
    addMember(churchA, operator, "operator"),
    addMember(churchA, musician, "musician"),
    addMember(churchA, member, "member"),
  ]);
  song = songPayload(churchA);
  const { error } = await saveSong(leader.client, song);
  if (error) throw error;
});

afterAll(async () => {
  await cleanup();
});

const readSong = (user: TestUser | null, id: string) =>
  (user ? user.client : anonClient()).from("songs").select("id, title_am").eq("id", id);

describe("save_song", () => {
  it("creates the song, its sections, arrangement and search keys", async () => {
    const { data } = await leader.client
      .from("songs")
      .select("title_am, first_line, search_all_norm, visibility, status, created_by")
      .eq("id", song.id)
      .single();
    expect(data).toMatchObject({
      title_am: "የሙከራ መዝሙር",
      first_line: "ሠላም ለዓለም ይሁን",
      visibility: "private",
      status: "draft",
      created_by: leader.id,
    });
    expect(data?.search_all_norm).toContain("ሰላም ለአለም");

    const { data: sections } = await leader.client
      .from("song_sections")
      .select("id, sort_order")
      .eq("song_id", song.id)
      .order("sort_order");
    expect(sections?.map((s) => s.id)).toEqual(song.sections.map((s) => s.id));

    const { data: arrangement } = await leader.client
      .from("song_arrangements")
      .select("sequence, is_default, organization_id")
      .eq("song_id", song.id)
      .single();
    expect(arrangement).toEqual({
      sequence: song.arrangement,
      is_default: true,
      organization_id: churchA,
    });
  });

  it("is idempotent, reorders, updates and removes sections", async () => {
    const draft = songPayload(churchA);
    await saveSong(leader.client, draft);
    await saveSong(leader.client, draft);
    const [v1, chorus] = draft.sections;
    const updated: SongPayload = {
      ...draft,
      title_am: "የተቀየረ ርዕስ",
      sections: [{ ...chorus!, lyrics: "አዲስ አዝማች" }],
      arrangement: [],
    };
    const { error } = await saveSong(leader.client, updated);
    expect(error).toBeNull();

    const { data: sections } = await leader.client
      .from("song_sections")
      .select("id, lyrics, sort_order")
      .eq("song_id", draft.id);
    expect(sections).toEqual([{ id: chorus!.id, lyrics: "አዲስ አዝማች", sort_order: 0 }]);
    expect(sections?.some((s) => s.id === v1!.id)).toBe(false);

    const { data: arrangements } = await leader.client
      .from("song_arrangements")
      .select("id")
      .eq("song_id", draft.id);
    expect(arrangements).toEqual([]);

    const { data } = await leader.client
      .from("songs")
      .select("title_am, first_line")
      .eq("id", draft.id)
      .single();
    expect(data).toEqual({ title_am: "የተቀየረ ርዕስ", first_line: "አዲስ አዝማች" });
  });

  it("rejects arrangements that point at another song's sections", async () => {
    const other = songPayload(churchA);
    await saveSong(leader.client, other);
    const bad = songPayload(churchA, { arrangement: [other.sections[0]!.id] });
    const { error } = await saveSong(leader.client, bad);
    expect(error?.message).toMatch(/arrangement_invalid_section/);
  });

  it("owners, admins and worship leaders can save; other roles cannot", async () => {
    for (const editor of [owner, admin, leader]) {
      const { error } = await saveSong(editor.client, songPayload(churchA));
      expect(error, editor.email).toBeNull();
    }
    for (const reader of [operator, musician, member]) {
      const { error } = await saveSong(reader.client, songPayload(churchA));
      expect(error?.code, reader.email).toBe("42501");
      const edit = await saveSong(reader.client, { ...song, title_am: "hijack" });
      expect(edit.error, reader.email).not.toBeNull();
    }
  });

  it("everyone can write songs in their own personal workspace", async () => {
    const { error } = await saveSong(member.client, songPayload(member.personalOrgId));
    expect(error).toBeNull();
  });

  it("outsiders cannot create or edit another tenant's songs", async () => {
    expect((await saveSong(outsider.client, songPayload(churchA))).error?.code).toBe("42501");
    expect(
      (await saveSong(outsider.client, { ...song, organization_id: churchB })).error,
    ).not.toBeNull();
    const { data } = await leader.client
      .from("songs")
      .select("title_am")
      .eq("id", song.id)
      .single();
    expect(data?.title_am).toBe("የሙከራ መዝሙር");
  });

  it("cannot attach another tenant's catalogue entries", async () => {
    const { data: artist } = await outsider.client
      .from("artists")
      .insert({ organization_id: churchB, name_am: "የቢ አርቲስት" })
      .select("id")
      .single();
    const withArtist = songPayload(churchA, { artist_ids: [artist!.id] });
    expect((await saveSong(leader.client, withArtist)).error?.message).toMatch(
      /artist_not_allowed/,
    );

    const { data: category } = await outsider.client
      .from("categories")
      .insert({ organization_id: churchB, name_am: "ምድብ", slug: "b-category" })
      .select("id")
      .single();
    const withCategory = songPayload(churchA, { category_id: category!.id });
    expect((await saveSong(leader.client, withCategory)).error?.message).toMatch(
      /category_not_allowed/,
    );
  });

  it("accepts platform artists and categories", async () => {
    const payload = songPayload(churchA, {
      artist_ids: [DEMO.artist],
      category_id: DEMO.categoryPraise,
    });
    expect((await saveSong(leader.client, payload)).error).toBeNull();
  });
});

describe("songs: reading", () => {
  it("anon cannot read private songs or their sections", async () => {
    expect((await readSong(null, song.id)).data).toEqual([]);
    const { data } = await anonClient().from("song_sections").select("id").eq("song_id", song.id);
    expect(data).toEqual([]);
  });

  it("anon can read approved public songs and their sections", async () => {
    expect((await readSong(null, DEMO.song1)).data).toHaveLength(1);
    const { data } = await anonClient()
      .from("song_sections")
      .select("id")
      .eq("song_id", DEMO.song1);
    expect(data?.length).toBeGreaterThan(0);
  });

  it("anon cannot see who created songs", async () => {
    const { error } = await anonClient().from("songs").select("created_by").eq("id", DEMO.song1);
    expect(error?.code).toBe("42501");
  });

  it("every member role can read the church's songs, sections and arrangement", async () => {
    for (const user of [owner, admin, leader, operator, musician, member]) {
      expect((await readSong(user, song.id)).data, user.email).toHaveLength(1);
      const { data } = await user.client
        .from("song_arrangements")
        .select("id")
        .eq("song_id", song.id);
      expect(data, user.email).toHaveLength(1);
    }
  });

  it("outsiders see nothing of another tenant's songs", async () => {
    expect((await readSong(outsider, song.id)).data).toEqual([]);
    for (const table of ["song_sections", "song_artists", "song_arrangements"] as const) {
      const { data } = await outsider.client.from(table).select("id").eq("song_id", song.id);
      expect(data, table).toEqual([]);
    }
  });
});

describe("songs: publishing and protected columns", () => {
  it("nobody can make a song public or approved through the API", async () => {
    const visibility = await owner.client
      .from("songs")
      .update({ visibility: "public" })
      .eq("id", song.id);
    expect(visibility.error?.code).toBe("42501");
    const status = await owner.client
      .from("songs")
      .update({ status: "approved" })
      .eq("id", song.id);
    expect(status.error?.code).toBe("42501");
    const approvedInsert = await owner.client.from("songs").insert({
      owner_organization_id: churchA,
      title_am: "x",
      visibility: "public",
      status: "approved",
    });
    expect(approvedInsert.error?.code).toBe("42501");
  });

  it("a public song must be approved with cleared rights, even for server credentials", async () => {
    const { error } = await adminClient()
      .from("songs")
      .update({ visibility: "public", status: "approved", rights_status: "unknown" })
      .eq("id", song.id);
    expect(error?.code).toBe("23514");
  });

  it("search keys can't be written by clients", async () => {
    const { error } = await owner.client
      .from("songs")
      .update({ search_all_norm: "spam" })
      .eq("id", song.id);
    expect(error?.code).toBe("42501");
  });

  it("songs can't be hard-deleted through the API", async () => {
    const { error } = await owner.client.from("songs").delete().eq("id", song.id);
    expect(error?.code).toBe("42501");
  });

  it("editors can soft-delete; the song then disappears for members", async () => {
    const doomed = songPayload(churchA);
    await saveSong(leader.client, doomed);
    const byMusician = await musician.client.rpc("delete_song", { p_song_id: doomed.id });
    expect(byMusician.error?.code).toBe("42501");
    const byOutsider = await outsider.client.rpc("delete_song", { p_song_id: doomed.id });
    expect(byOutsider.error?.code).toBe("42501");
    expect((await readSong(member, doomed.id)).data).toHaveLength(1);

    const direct = await leader.client
      .from("songs")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", doomed.id);
    expect(direct.error?.code).toBe("42501");

    const { error } = await leader.client.rpc("delete_song", { p_song_id: doomed.id });
    expect(error).toBeNull();
    expect((await readSong(member, doomed.id)).data).toEqual([]);
    expect((await readSong(leader, doomed.id)).data).toEqual([]);
  });
});

describe("sections and arrangements: direct writes", () => {
  it("only editors can change sections", async () => {
    const sectionId = song.sections[0]!.id;
    const byMusician = await musician.client
      .from("song_sections")
      .update({ lyrics: "changed" })
      .eq("id", sectionId)
      .select("id");
    expect(byMusician.data).toEqual([]);
    const insert = await outsider.client
      .from("song_sections")
      .insert({ song_id: song.id, type: "verse", lyrics: "intrusion" });
    expect(insert.error?.code).toBe("42501");
  });

  it("operators may adjust arrangements (studio overrides); musicians may not", async () => {
    const sequence = [song.sections[1]!.id, song.sections[0]!.id];
    const byOperator = await operator.client
      .from("song_arrangements")
      .update({ sequence })
      .eq("song_id", song.id)
      .select("sequence");
    expect(byOperator.data).toEqual([{ sequence }]);
    const byMusician = await musician.client
      .from("song_arrangements")
      .update({ sequence: [] })
      .eq("song_id", song.id)
      .select("id");
    expect(byMusician.data).toEqual([]);
  });

  it("outsiders can't create arrangements for another tenant's songs", async () => {
    const { error } = await outsider.client
      .from("song_arrangements")
      .insert({ song_id: song.id, organization_id: churchB, sequence: [] });
    expect(error?.code).toBe("42501");
  });
});

describe("catalogue: categories, artists, albums", () => {
  it("anon sees platform entries only", async () => {
    const { data } = await anonClient().from("categories").select("organization_id");
    expect(data?.length).toBeGreaterThan(0);
    expect(data?.every((c) => c.organization_id === null)).toBe(true);
  });

  it("editors create organization entries; members and outsiders can't", async () => {
    const created = await leader.client
      .from("albums")
      .insert({ organization_id: churchA, title_am: "የሙከራ አልበም" })
      .select("id")
      .single();
    expect(created.error).toBeNull();
    const byMember = await member.client
      .from("artists")
      .insert({ organization_id: churchA, name_am: "x" });
    expect(byMember.error?.code).toBe("42501");
    const byOutsider = await outsider.client
      .from("albums")
      .insert({ organization_id: churchA, title_am: "x" });
    expect(byOutsider.error?.code).toBe("42501");
    const visible = await outsider.client.from("albums").select("id").eq("id", created.data!.id);
    expect(visible.data).toEqual([]);
  });

  it("nobody can create platform-level entries through the API", async () => {
    const { error } = await owner.client
      .from("artists")
      .insert({ organization_id: null, name_am: "fake" });
    expect(error?.code).toBe("42501");
  });
});

describe("favorites and recent songs", () => {
  it("users favourite songs they can read, and only see their own favourites", async () => {
    expect((await member.client.from("favorites").insert({ song_id: song.id })).error).toBeNull();
    expect(
      (await member.client.from("favorites").insert({ song_id: DEMO.song1 })).error,
    ).toBeNull();
    const intrusion = await outsider.client.from("favorites").insert({ song_id: song.id });
    expect(intrusion.error?.code).toBe("42501");
    const { data: mine } = await member.client.from("favorites").select("song_id");
    expect(mine).toHaveLength(2);
    const { data: theirs } = await leader.client
      .from("favorites")
      .select("song_id")
      .eq("user_id", member.id);
    expect(theirs).toEqual([]);
  });

  it("records recently opened songs, once per song", async () => {
    await member.client.rpc("touch_recent_song", { p_song_id: song.id });
    await member.client.rpc("touch_recent_song", { p_song_id: song.id });
    const { data } = await member.client.from("recent_songs").select("song_id");
    expect(data).toEqual([{ song_id: song.id }]);
    const blocked = await outsider.client.rpc("touch_recent_song", { p_song_id: song.id });
    expect(blocked.error).not.toBeNull();
  });
});

describe("search_songs and find_similar_songs", () => {
  it("finds a song by a partial lyric line with homophone variants", async () => {
    // Stored: "ፀጋው በዝቶልናል" and "ሠላም ለዓለም ይሁን"
    for (const query of ["ጸጋው በዝቶ", "ሰላም ለአለም", "ሃሌ"]) {
      const { data, error } = await member.client.rpc("search_songs", {
        p_query: query,
        p_organization_id: churchA,
      });
      expect(error).toBeNull();
      expect(
        data?.map((r) => r.id),
        query,
      ).toContain(song.id);
    }
  });

  it("ranks a title match above a lyrics match", async () => {
    const titleHit = songPayload(churchA, {
      title_am: "ልዩ ቃል ርዕስ",
      sections: [{ id: crypto.randomUUID(), type: "verse", lyrics: "ምንም" }],
      arrangement: [],
    });
    const lyricHit = songPayload(churchA, {
      title_am: "ሌላ",
      sections: [{ id: crypto.randomUUID(), type: "verse", lyrics: "መስመር\nልዩ ቃል በግጥም" }],
      arrangement: [],
    });
    await saveSong(leader.client, lyricHit);
    await saveSong(leader.client, titleHit);
    const { data } = await leader.client.rpc("search_songs", {
      p_query: "ልዩ ቃል",
      p_organization_id: churchA,
    });
    expect(data?.slice(0, 2).map((r) => [r.id, r.match_kind])).toEqual([
      [titleHit.id, "title"],
      [lyricHit.id, "lyrics"],
    ]);
  });

  it("never returns songs the caller can't read", async () => {
    const { data } = await outsider.client.rpc("search_songs", {
      p_query: "",
      p_organization_id: churchA,
    });
    expect(data).toEqual([]);
    const anon = await anonClient().rpc("search_songs", {
      p_query: "ሰላም",
      p_organization_id: churchA,
    });
    expect(anon.data).toEqual([]);
  });

  it("searches the public library (including for anon)", async () => {
    const { data } = await anonClient().rpc("search_songs", { p_query: "ሀይል" });
    expect(data?.map((r) => r.id)).toEqual([DEMO.song2]);
  });

  it("reports total counts for pagination", async () => {
    const { data } = await leader.client.rpc("search_songs", {
      p_query: "",
      p_organization_id: churchA,
      p_limit: 2,
    });
    expect(data).toHaveLength(2);
    expect(Number(data![0]!.total_count)).toBeGreaterThan(2);
  });

  it("filters to favourites", async () => {
    const { data } = await member.client.rpc("search_songs", {
      p_organization_id: churchA,
      p_favorites_only: true,
    });
    expect(data?.map((r) => r.id)).toEqual([song.id]);
    expect(data?.[0]?.is_favorite).toBe(true);
  });

  it("filters by artist and album", async () => {
    const { data: album } = await leader.client
      .from("albums")
      .insert({ organization_id: churchA, title_am: "የማጣሪያ አልበም" })
      .select("id")
      .single();
    const tagged = songPayload(churchA, { artist_ids: [DEMO.artist], album_id: album!.id });
    expect((await saveSong(leader.client, tagged)).error).toBeNull();

    const byArtist = await leader.client.rpc("search_songs", {
      p_organization_id: churchA,
      p_artist_id: DEMO.artist,
    });
    expect(byArtist.data?.map((r) => r.id)).toContain(tagged.id);
    expect(byArtist.data?.some((r) => r.id === song.id)).toBe(false);

    const byAlbum = await leader.client.rpc("search_songs", {
      p_organization_id: churchA,
      p_album_id: album!.id,
    });
    expect(byAlbum.data?.map((r) => r.id)).toEqual([tagged.id]);
  });

  it("warns about likely duplicates in the same workspace only", async () => {
    // A title and first line of its own: the other tests here save many songs called
    // "የሙከራ መዝሙር", and only the five closest matches come back (in no set order among ties).
    const verse = crypto.randomUUID();
    const original = songPayload(churchA, {
      title_am: "የተደጋጋሚ ፍለጋ ማሳያ",
      sections: [{ id: verse, type: "verse", number: 1, lyrics: "ብርሃን በጨለማ ያበራል\nሁለተኛ መስመር" }],
      arrangement: [verse],
    });
    expect((await saveSong(leader.client, original)).error).toBeNull();

    const { data } = await leader.client.rpc("find_similar_songs", {
      p_organization_id: churchA,
      p_title: "የተደጋጋሚ ፍለጋ ማሳያ",
      p_first_line: "",
    });
    expect(data?.map((r) => r.id)).toContain(original.id);
    const byFirstLine = await leader.client.rpc("find_similar_songs", {
      p_organization_id: churchA,
      p_title: "",
      p_first_line: "ብርሃን በጨለማ ያበራል",
    });
    expect(byFirstLine.data?.map((r) => r.id)).toContain(original.id);
    const outsiderView = await outsider.client.rpc("find_similar_songs", {
      p_organization_id: churchA,
      p_title: "የተደጋጋሚ ፍለጋ ማሳያ",
      p_first_line: "",
    });
    expect(outsiderView.data).toEqual([]);
  });
});
