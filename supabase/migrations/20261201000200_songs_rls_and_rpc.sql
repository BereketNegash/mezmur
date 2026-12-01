-- M1: privileges, row-level security and RPCs for songs and the catalogue (Spec §6).
--
-- Editors (owner, admin, worship_leader) write their organization's songs and catalogue.
-- Every member reads them. Approved public songs (and platform categories/artists/albums)
-- are readable by everyone, including anon. Nobody can make a song public through the
-- API: visibility/status/approval columns are not granted to clients at all.

-- Privileges ---------------------------------------------------------------------------------

revoke all on table
  public.categories, public.artists, public.albums, public.songs, public.song_sections,
  public.song_artists, public.song_arrangements, public.favorites, public.recent_songs
from anon, authenticated;

grant all on table
  public.categories, public.artists, public.albums, public.songs, public.song_sections,
  public.song_artists, public.song_arrangements, public.favorites, public.recent_songs
to service_role;

-- Public catalogue (anon): no user ids.
grant select on table public.categories, public.albums, public.song_sections, public.song_artists to anon;
grant select (id, organization_id, name_am, name_en, slug, kind, bio, image_path, links,
              verification_status, search_name_norm, created_at, updated_at, deleted_at)
  on table public.artists to anon;
grant select (id, owner_organization_id, title_am, title_en, transliteration, slug, album_id,
              category_id, language, key, tempo, visibility, rights_status, copyright_owner,
              license_reference, source_note, status, approved_at, forked_from_song_id, first_line,
              search_title_norm, search_lead_norm, search_text_norm, search_artist_norm,
              search_all_norm, created_at, updated_at, deleted_at)
  on table public.songs to anon;
-- Needed so search_songs() can be planned for anon; RLS returns no rows to anon.
grant select (song_id, user_id) on table public.favorites to anon;

-- Signed-in users.
grant select on table public.categories to authenticated;
grant insert (organization_id, name_am, name_en, slug) on table public.categories to authenticated;
grant update (name_am, name_en, slug) on table public.categories to authenticated;

grant select on table public.artists to authenticated;
grant insert (organization_id, name_am, name_en, slug, kind, bio, links) on table public.artists to authenticated;
grant update (name_am, name_en, slug, kind, bio, links) on table public.artists to authenticated;

grant select on table public.albums to authenticated;
grant insert (organization_id, title_am, title_en, primary_artist_id, release_year, language, copyright_owner)
  on table public.albums to authenticated;
grant update (title_am, title_en, primary_artist_id, release_year, language, copyright_owner)
  on table public.albums to authenticated;

grant select on table public.songs to authenticated;
grant insert (id, owner_organization_id, title_am, title_en, transliteration, album_id, category_id,
              language, key, tempo, rights_status, copyright_owner, license_reference, source_note,
              forked_from_song_id)
  on table public.songs to authenticated;
grant update (title_am, title_en, transliteration, album_id, category_id, language, key, tempo,
              rights_status, copyright_owner, license_reference, source_note)
  on table public.songs to authenticated;
-- Soft deletes go through delete_song(): an UPDATE that hides a row from its own SELECT
-- policy is rejected by RLS, so clients never write deleted_at directly.

grant select, delete on table public.song_sections to authenticated;
grant insert (id, song_id, type, label, number, lyrics, sort_order) on table public.song_sections to authenticated;
grant update (type, label, number, lyrics, sort_order) on table public.song_sections to authenticated;

grant select, delete on table public.song_artists to authenticated;
grant insert (song_id, artist_id, role) on table public.song_artists to authenticated;

grant select, delete on table public.song_arrangements to authenticated;
grant insert (id, song_id, organization_id, name, sequence, is_default) on table public.song_arrangements to authenticated;
grant update (name, sequence, is_default) on table public.song_arrangements to authenticated;

grant select, delete on table public.favorites to authenticated;
grant insert (song_id) on table public.favorites to authenticated;

grant select, delete on table public.recent_songs to authenticated;
grant insert (song_id) on table public.recent_songs to authenticated;
grant update (last_opened_at) on table public.recent_songs to authenticated;

-- Row-level security -------------------------------------------------------------------------

alter table public.categories enable row level security;
alter table public.artists enable row level security;
alter table public.albums enable row level security;
alter table public.songs enable row level security;
alter table public.song_sections enable row level security;
alter table public.song_artists enable row level security;
alter table public.song_arrangements enable row level security;
alter table public.favorites enable row level security;
alter table public.recent_songs enable row level security;

-- Catalogue: categories, artists, albums share one shape.

create policy "categories: platform and own organization"
  on public.categories for select to anon, authenticated
  using (
    (deleted_at is null and (organization_id is null or private.is_org_member(organization_id)))
    or private.is_platform_admin('manage_catalog')
  );
create policy "categories: editors create"
  on public.categories for insert to authenticated
  with check (organization_id is not null and private.is_org_editor(organization_id));
create policy "categories: editors update"
  on public.categories for update to authenticated
  using (organization_id is not null and deleted_at is null and private.is_org_editor(organization_id))
  with check (organization_id is not null and private.is_org_editor(organization_id));

create policy "artists: platform and own organization"
  on public.artists for select to anon, authenticated
  using (
    (deleted_at is null and (organization_id is null or private.is_org_member(organization_id)))
    or private.is_platform_admin('manage_catalog')
  );
create policy "artists: editors create"
  on public.artists for insert to authenticated
  with check (organization_id is not null and private.is_org_editor(organization_id));
create policy "artists: editors update"
  on public.artists for update to authenticated
  using (organization_id is not null and deleted_at is null and private.is_org_editor(organization_id))
  with check (organization_id is not null and private.is_org_editor(organization_id));

create policy "albums: platform and own organization"
  on public.albums for select to anon, authenticated
  using (
    (deleted_at is null and (organization_id is null or private.is_org_member(organization_id)))
    or private.is_platform_admin('manage_catalog')
  );
create policy "albums: editors create"
  on public.albums for insert to authenticated
  with check (organization_id is not null and private.is_org_editor(organization_id));
create policy "albums: editors update"
  on public.albums for update to authenticated
  using (organization_id is not null and deleted_at is null and private.is_org_editor(organization_id))
  with check (organization_id is not null and private.is_org_editor(organization_id));

-- Songs.

create policy "songs: members read own organization; everyone reads approved public"
  on public.songs for select to anon, authenticated
  using (
    (
      deleted_at is null
      and (
        (owner_organization_id is not null and private.is_org_member(owner_organization_id))
        or (visibility = 'public' and status = 'approved')
      )
    )
    or private.is_platform_admin('manage_catalog')
  );

create policy "songs: editors create private songs"
  on public.songs for insert to authenticated
  with check (
    owner_organization_id is not null
    and private.is_org_editor(owner_organization_id)
    and visibility = 'private'
    and status = 'draft'
  );

create policy "songs: editors update"
  on public.songs for update to authenticated
  using (
    deleted_at is null
    and owner_organization_id is not null
    and private.is_org_editor(owner_organization_id)
  )
  with check (owner_organization_id is not null and private.is_org_editor(owner_organization_id));

-- No delete policy: songs are soft-deleted with delete_song().

-- Sections and song artists follow their song.

create policy "song_sections: readable when the song is"
  on public.song_sections for select to anon, authenticated
  using (exists (select 1 from public.songs s where s.id = song_id));
create policy "song_sections: editors insert"
  on public.song_sections for insert to authenticated
  with check (private.can_edit_song(song_id));
create policy "song_sections: editors update"
  on public.song_sections for update to authenticated
  using (private.can_edit_song(song_id))
  with check (private.can_edit_song(song_id));
create policy "song_sections: editors delete"
  on public.song_sections for delete to authenticated
  using (private.can_edit_song(song_id));

create policy "song_artists: readable when the song is"
  on public.song_artists for select to anon, authenticated
  using (exists (select 1 from public.songs s where s.id = song_id));
create policy "song_artists: editors insert"
  on public.song_artists for insert to authenticated
  with check (private.can_edit_song(song_id));
create policy "song_artists: editors delete"
  on public.song_artists for delete to authenticated
  using (private.can_edit_song(song_id));

-- Arrangements belong to an organization (operators may adjust them in the studio).

create policy "song_arrangements: members read"
  on public.song_arrangements for select to authenticated
  using (
    private.is_org_member(organization_id)
    and exists (select 1 from public.songs s where s.id = song_id)
  );
create policy "song_arrangements: editors and operators insert"
  on public.song_arrangements for insert to authenticated
  with check (
    private.has_org_role(organization_id, array['owner', 'admin', 'worship_leader', 'operator']::public.org_role[])
    and exists (select 1 from public.songs s where s.id = song_id)
  );
create policy "song_arrangements: editors and operators update"
  on public.song_arrangements for update to authenticated
  using (private.has_org_role(organization_id, array['owner', 'admin', 'worship_leader', 'operator']::public.org_role[]))
  with check (private.has_org_role(organization_id, array['owner', 'admin', 'worship_leader', 'operator']::public.org_role[]));
create policy "song_arrangements: editors and operators delete"
  on public.song_arrangements for delete to authenticated
  using (private.has_org_role(organization_id, array['owner', 'admin', 'worship_leader', 'operator']::public.org_role[]));

-- Personal lists.

create policy "favorites: own"
  on public.favorites for select to authenticated
  using (user_id = (select auth.uid()));
create policy "favorites: add readable songs"
  on public.favorites for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.songs s where s.id = song_id));
create policy "favorites: remove own"
  on public.favorites for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "recent_songs: own"
  on public.recent_songs for select to authenticated
  using (user_id = (select auth.uid()));
create policy "recent_songs: add readable songs"
  on public.recent_songs for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.songs s where s.id = song_id));
create policy "recent_songs: update own"
  on public.recent_songs for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "recent_songs: remove own"
  on public.recent_songs for delete to authenticated
  using (user_id = (select auth.uid()));

-- save_song: one atomic write for the editor ------------------------------------------------
--
-- Runs as the caller (security invoker), so RLS and column privileges apply to every
-- statement. Payload: { id, organization_id, title_am, title_en, transliteration, language,
-- key, tempo, category_id, album_id, rights_status, copyright_owner, license_reference,
-- source_note, sections: [{ id, type, label, number, lyrics }], arrangement: [sectionId…],
-- artist_ids: [uuid…] }. Client-generated ids make autosave idempotent.

create or replace function public.save_song(p_song jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_org uuid;
  v_sections jsonb := coalesce(p_song -> 'sections', '[]'::jsonb);
  v_section_ids uuid[];
  v_arrangement jsonb := p_song -> 'arrangement';
  v_artists jsonb := p_song -> 'artist_ids';
  v_updated timestamptz;
begin
  begin
    v_id := (p_song ->> 'id')::uuid;
    v_org := (p_song ->> 'organization_id')::uuid;
  exception when invalid_text_representation then
    raise exception 'invalid_song' using errcode = '22023';
  end;
  if v_id is null or v_org is null or jsonb_typeof(v_sections) <> 'array' then
    raise exception 'invalid_song' using errcode = '22023';
  end if;
  if jsonb_array_length(v_sections) > 100 then
    raise exception 'too_many_sections' using errcode = '22023';
  end if;

  if exists (select 1 from public.songs s where s.id = v_id) then
    update public.songs set
      title_am = btrim(p_song ->> 'title_am'),
      title_en = nullif(btrim(p_song ->> 'title_en'), ''),
      transliteration = nullif(btrim(p_song ->> 'transliteration'), ''),
      language = coalesce(nullif(p_song ->> 'language', ''), 'am'),
      key = nullif(btrim(p_song ->> 'key'), ''),
      tempo = nullif(p_song ->> 'tempo', '')::integer,
      category_id = nullif(p_song ->> 'category_id', '')::uuid,
      album_id = nullif(p_song ->> 'album_id', '')::uuid,
      rights_status = coalesce(nullif(p_song ->> 'rights_status', ''), 'unknown')::public.rights_status,
      copyright_owner = nullif(btrim(p_song ->> 'copyright_owner'), ''),
      license_reference = nullif(btrim(p_song ->> 'license_reference'), ''),
      source_note = nullif(btrim(p_song ->> 'source_note'), '')
    where id = v_id and owner_organization_id = v_org;
    if not found then
      raise exception 'song_not_editable' using errcode = '42501';
    end if;
  else
    insert into public.songs (
      id, owner_organization_id, title_am, title_en, transliteration, language, key, tempo,
      category_id, album_id, rights_status, copyright_owner, license_reference, source_note
    ) values (
      v_id, v_org, btrim(p_song ->> 'title_am'),
      nullif(btrim(p_song ->> 'title_en'), ''),
      nullif(btrim(p_song ->> 'transliteration'), ''),
      coalesce(nullif(p_song ->> 'language', ''), 'am'),
      nullif(btrim(p_song ->> 'key'), ''),
      nullif(p_song ->> 'tempo', '')::integer,
      nullif(p_song ->> 'category_id', '')::uuid,
      nullif(p_song ->> 'album_id', '')::uuid,
      coalesce(nullif(p_song ->> 'rights_status', ''), 'unknown')::public.rights_status,
      nullif(btrim(p_song ->> 'copyright_owner'), ''),
      nullif(btrim(p_song ->> 'license_reference'), ''),
      nullif(btrim(p_song ->> 'source_note'), '')
    );
  end if;

  -- Sections: one upsert and one delete, so search keys are refreshed once per statement.
  insert into public.song_sections as ss (id, song_id, type, label, number, lyrics, sort_order)
  select (e ->> 'id')::uuid,
         v_id,
         coalesce(nullif(e ->> 'type', ''), 'verse')::public.section_type,
         nullif(btrim(e ->> 'label'), ''),
         nullif(e ->> 'number', '')::integer,
         coalesce(e ->> 'lyrics', ''),
         (o - 1)::integer
  from jsonb_array_elements(v_sections) with ordinality as t(e, o)
  on conflict (id) do update
    set type = excluded.type,
        label = excluded.label,
        number = excluded.number,
        lyrics = excluded.lyrics,
        sort_order = excluded.sort_order
    where ss.song_id = v_id;

  select coalesce(array_agg((e ->> 'id')::uuid), '{}') into v_section_ids
  from jsonb_array_elements(v_sections) e;

  delete from public.song_sections ss where ss.song_id = v_id and not (ss.id = any (v_section_ids));

  -- Default arrangement for the owning organization (null / [] = plain section order).
  if p_song ? 'arrangement' then
    if v_arrangement is null or jsonb_typeof(v_arrangement) <> 'array' or jsonb_array_length(v_arrangement) = 0 then
      delete from public.song_arrangements a
      where a.song_id = v_id and a.organization_id = v_org and a.is_default;
    else
      insert into public.song_arrangements as a (song_id, organization_id, name, sequence, is_default)
      values (v_id, v_org, 'Default', v_arrangement, true)
      on conflict (song_id, organization_id) where is_default
      do update set sequence = excluded.sequence;
    end if;
  end if;

  -- Primary artists.
  if v_artists is not null and jsonb_typeof(v_artists) = 'array' then
    delete from public.song_artists sa
    where sa.song_id = v_id
      and sa.role = 'primary'
      and not (sa.artist_id = any (array(select (x #>> '{}')::uuid from jsonb_array_elements(v_artists) x)));
    insert into public.song_artists (song_id, artist_id, role)
    select v_id, (x #>> '{}')::uuid, 'primary' from jsonb_array_elements(v_artists) x
    on conflict (song_id, artist_id, role) do nothing;
  end if;

  select s.updated_at into v_updated from public.songs s where s.id = v_id;
  return jsonb_build_object('id', v_id, 'updated_at', v_updated);
end;
$$;

revoke all on function public.save_song(jsonb) from public, anon;
grant execute on function public.save_song(jsonb) to authenticated, service_role;

-- search_songs ---------------------------------------------------------------------------------
--
-- Library search (Spec §8). Runs as the caller, so RLS decides what can be found.
--   p_organization_id: a workspace's songs; null = the approved public library.
-- Matching: every query token must occur in the song's search key (titles, lyrics,
-- artists) — partial words and partial lines both work, and homophones are folded.
-- Ranking: title > first line / chorus > other lyrics > artist, whole-word and title
-- similarity as tie-breakers. If nothing matches, a fuzzy pass (trigram word similarity)
-- catches typos.

create or replace function public.search_songs(
  p_query text default '',
  p_organization_id uuid default null,
  p_category_id uuid default null,
  p_artist_id uuid default null,
  p_language text default null,
  p_favorites_only boolean default false,
  p_sort text default 'relevance',
  p_limit integer default 20,
  p_offset integer default 0,
  p_album_id uuid default null
)
returns table (
  id uuid,
  title_am text,
  title_en text,
  transliteration text,
  language text,
  owner_organization_id uuid,
  visibility public.song_visibility,
  first_line text,
  matched_line text,
  artist_names text,
  category_id uuid,
  is_favorite boolean,
  match_kind text,
  rank real,
  created_at timestamptz,
  updated_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_query text := coalesce(public.search_key(p_query), '');
  v_patterns text[];
  v_filters text := 's.deleted_at is null';
  v_token_filter text := '';
  v_order text;
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_sql text;
begin
  -- Search keys only contain letters, digits and spaces, so LIKE wildcards can't sneak in.
  if v_query <> '' then
    select array_agg(distinct '%' || t || '%') into v_patterns
    from unnest(string_to_array(v_query, ' ')) t;
    for i in 1 .. cardinality(v_patterns) loop
      v_token_filter := v_token_filter || format(' and s.search_all_norm like $5[%s]', i);
    end loop;
  end if;

  if p_organization_id is null then
    v_filters := v_filters || ' and s.visibility = ''public'' and s.status = ''approved''';
  else
    v_filters := v_filters || ' and s.owner_organization_id = $1';
  end if;
  if p_category_id is not null then
    v_filters := v_filters || ' and s.category_id = $2';
  end if;
  if p_artist_id is not null then
    v_filters := v_filters
      || ' and exists (select 1 from public.song_artists sa where sa.song_id = s.id and sa.artist_id = $3)';
  end if;
  if p_language is not null then
    v_filters := v_filters || ' and s.language = $4';
  end if;
  if p_album_id is not null then
    v_filters := v_filters || ' and s.album_id = $9';
  end if;
  if p_favorites_only then
    v_filters := v_filters
      || ' and exists (select 1 from public.favorites f where f.song_id = s.id and f.user_id = auth.uid())';
  end if;

  v_order := case
    when p_sort = 'title' then 's.title_am, s.id'
    when p_sort = 'recent' then 's.created_at desc, s.id'
    when v_query = '' then 's.title_am, s.id'
    else 'm.rank desc, s.title_am, s.id'
  end;

  v_sql := $sql$
    select s.id, s.title_am, s.title_en, s.transliteration, s.language::text,
           s.owner_organization_id, s.visibility, s.first_line,
           -- The first lyric line containing the whole query (shown in results).
           case when $6 = '' then null else (
             select btrim(l)
             from public.song_sections ss
             cross join lateral regexp_split_to_table(ss.lyrics, E'\n') with ordinality as x(l, n)
             where ss.song_id = s.id and public.search_key(l) like '%%' || $6 || '%%'
             order by ss.sort_order, x.n
             limit 1
           ) end as matched_line,
           (select string_agg(coalesce(a.name_am, a.name_en), ', ' order by a.name_am)
              from public.song_artists sa
              join public.artists a on a.id = sa.artist_id and a.deleted_at is null
             where sa.song_id = s.id) as artist_names,
           s.category_id,
           exists (select 1 from public.favorites f where f.song_id = s.id and f.user_id = auth.uid()) as is_favorite,
           m.match_kind, m.rank::real, s.created_at, s.updated_at,
           count(*) over () as total_count
    from public.songs s
    cross join lateral (
      select
        case
          when $6 = '' then null
          when s.search_title_norm like '%%' || $6 || '%%' then 'title'
          when s.search_lead_norm like '%%' || $6 || '%%' then 'lead'
          when s.search_text_norm like '%%' || $6 || '%%' then 'lyrics'
          when s.search_artist_norm like '%%' || $6 || '%%' then 'artist'
          when s.search_title_norm like all ($5) then 'title'
          when s.search_lead_norm like all ($5) then 'lead'
          when s.search_text_norm like all ($5) then 'lyrics'
          else %L
        end as match_kind,
        case
          when $6 = '' then 0
          else
            (case
               when s.search_title_norm = $6 then 120
               when s.search_title_norm like $6 || '%%' then 110
               when s.search_title_norm like '%%' || $6 || '%%' then 100
               when s.search_lead_norm like '%%' || $6 || '%%' then 60
               when s.search_text_norm like '%%' || $6 || '%%' then 40
               when s.search_artist_norm like '%%' || $6 || '%%' then 20
               when s.search_title_norm like all ($5) then 90
               when s.search_lead_norm like all ($5) then 50
               when s.search_text_norm like all ($5) then 30
               else 10
             end)
            + (case when ' ' || s.search_all_norm || ' ' like '%% ' || $6 || ' %%' then 5 else 0 end)
            + extensions.similarity(s.search_title_norm, $6) * 10
            + extensions.word_similarity($6, s.search_all_norm) * 5
        end as rank
    ) m
    where %s %s
    order by %s
    limit $7 offset $8
  $sql$;

  return query execute format(v_sql, 'tokens', v_filters, v_token_filter, v_order)
    using p_organization_id, p_category_id, p_artist_id, p_language, v_patterns, v_query, v_limit, v_offset,
          p_album_id;

  if not found and v_query <> '' and v_offset = 0 and char_length(v_query) >= 3 then
    return query execute format(
      v_sql, 'fuzzy', v_filters,
      ' and $6 operator(extensions.<%) s.search_all_norm',
      'm.rank desc, s.title_am, s.id'
    )
    using p_organization_id, p_category_id, p_artist_id, p_language, v_patterns, v_query, v_limit, v_offset,
          p_album_id;
  end if;
end;
$$;

revoke all on function public.search_songs(text, uuid, uuid, uuid, text, boolean, text, integer, integer, uuid) from public;
grant execute on function public.search_songs(text, uuid, uuid, uuid, text, boolean, text, integer, integer, uuid)
  to anon, authenticated, service_role;

-- find_similar_songs: duplicate warning in the editor (Spec §9.1) ------------------------------

create or replace function public.find_similar_songs(
  p_organization_id uuid,
  p_title text,
  p_first_line text default '',
  p_exclude_id uuid default null
)
returns table (id uuid, title_am text, first_line text, score real)
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (
    select coalesce(public.search_key(p_title), '') as t,
           coalesce(public.search_key(p_first_line), '') as f
  )
  select s.id, s.title_am, s.first_line, m.score::real
  from public.songs s
  cross join q
  cross join lateral (
    select greatest(
      case when q.t <> '' then extensions.similarity(public.search_key(s.title_am), q.t) else 0 end,
      case when q.f <> '' and s.first_line <> ''
           then extensions.similarity(public.search_key(s.first_line), q.f) else 0 end
    ) as score
  ) m
  where s.owner_organization_id = p_organization_id
    and s.deleted_at is null
    and (p_exclude_id is null or s.id <> p_exclude_id)
    and m.score >= 0.6
  order by m.score desc
  limit 5;
$$;

revoke all on function public.find_similar_songs(uuid, text, text, uuid) from public, anon;
grant execute on function public.find_similar_songs(uuid, text, text, uuid) to authenticated, service_role;

-- touch_recent_song: "recently opened" list, capped at 50 per user ------------------------------

create or replace function public.touch_recent_song(p_song_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.recent_songs as r (song_id) values (p_song_id)
  on conflict (user_id, song_id) do update set last_opened_at = now();

  delete from public.recent_songs r
  where r.user_id = (select auth.uid())
    and r.id not in (
      select r2.id from public.recent_songs r2
      where r2.user_id = (select auth.uid())
      order by r2.last_opened_at desc
      limit 50
    );
end;
$$;

revoke all on function public.touch_recent_song(uuid) from public, anon;
grant execute on function public.touch_recent_song(uuid) to authenticated, service_role;

-- delete_song: soft delete (Spec §5: user content is never hard-deleted) ----------------------

create or replace function public.delete_song(p_song_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_edit_song(p_song_id) then
    raise exception 'song_not_editable' using errcode = '42501';
  end if;
  update public.songs set deleted_at = now() where id = p_song_id and deleted_at is null;
end;
$$;

revoke all on function public.delete_song(uuid) from public, anon;
grant execute on function public.delete_song(uuid) to authenticated, service_role;
