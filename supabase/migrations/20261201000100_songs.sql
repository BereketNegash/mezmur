-- M1: catalogue (categories, artists, albums), songs, sections, arrangements, favourites,
-- recent songs and Ethiopic-aware search (Spec §5, §8, §9.1, §9.2).

create extension if not exists pg_trgm with schema extensions;

-- Enums and domains -----------------------------------------------------------------------

create type public.artist_kind as enum ('solo', 'group', 'choir');
create type public.verification_status as enum ('unverified', 'pending', 'verified');
create type public.song_visibility as enum ('private', 'public');
create type public.rights_status as enum (
  'unknown', 'church_use_only', 'permission_granted', 'public_domain', 'restricted'
);
create type public.song_status as enum (
  'draft', 'pending_review', 'approved', 'rejected', 'needs_revision', 'archived'
);
create type public.section_type as enum (
  'verse', 'chorus', 'pre_chorus', 'bridge', 'intro', 'outro', 'refrain', 'tag', 'custom'
);
-- Song languages: Amharic, English, Tigrinya, Afaan Oromo, Ge'ez, other.
create domain public.song_language as text check (value in ('am', 'en', 'ti', 'om', 'gez', 'other'));

-- Search key ----------------------------------------------------------------------------------
--
-- Mirror of lib/search/ethiopic.ts `searchKey()`. The fold strings below are generated from
-- the TypeScript FOLD_TABLE; tests/integration/search-key-parity.test.ts checks that both
-- implementations agree.

create or replace function public.search_key(input text)
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      translate(
        regexp_replace(normalize(input, NFKD), '[̀-ͯ፝-፟]', '', 'g'),
        'ABCDEFGHIJKLMNOPQRSTUVWXYZሐሑሒሓሔሕሖኀኁኂኃኄኅኆሠሡሢሣሤሥሦሧዐዑዒዓዔዕዖፀፁፂፃፄፅፆሃኣ',
        'abcdefghijklmnopqrstuvwxyzሀሁሂሀሄህሆሀሁሂሀሄህሆሰሱሲሳሴስሶሷአኡኢአኤእኦጸጹጺጻጼጽጾሀአ'
      ),
      '[^a-z0-9ሀ-ፚ፩-፼ᎀ-᎙ⶀ-ⷞ꬀-꬯]+',
      ' ',
      'g'
    )
  );
$$;

grant execute on function public.search_key(text) to anon, authenticated, service_role;

-- Who may edit an organization's songs and catalogue.
create or replace function private.is_org_editor(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_org_role(org, array['owner', 'admin', 'worship_leader']::public.org_role[]);
$$;

revoke all on function private.is_org_editor(uuid) from public;
grant execute on function private.is_org_editor(uuid) to anon, authenticated, service_role;

-- Categories ----------------------------------------------------------------------------------

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  -- null = platform category, visible to everyone
  organization_id uuid references public.organizations (id) on delete cascade,
  name_am text not null check (char_length(btrim(name_am)) between 1 and 80),
  name_en text check (name_en is null or char_length(name_en) <= 80),
  slug text not null check (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique nulls not distinct (organization_id, slug)
);

create index categories_organization_id_idx on public.categories (organization_id);

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function private.set_updated_at();

-- Artists -------------------------------------------------------------------------------------

create table public.artists (
  id uuid primary key default gen_random_uuid(),
  -- null = platform artist (managed by platform admins)
  organization_id uuid references public.organizations (id) on delete cascade,
  name_am text not null check (char_length(btrim(name_am)) between 1 and 120),
  name_en text check (name_en is null or char_length(name_en) <= 120),
  slug text check (slug is null or slug ~ '^[a-z0-9](?:[a-z0-9-]{0,118}[a-z0-9])?$'),
  kind public.artist_kind not null default 'solo',
  bio text check (bio is null or char_length(bio) <= 4000),
  image_path text check (image_path is null or char_length(image_path) <= 512),
  links jsonb not null default '{}'::jsonb check (jsonb_typeof(links) = 'object'),
  verification_status public.verification_status not null default 'unverified',
  search_name_norm text not null default '',
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create unique index artists_org_slug_unique
  on public.artists (organization_id, slug) nulls not distinct
  where slug is not null;
create index artists_organization_id_idx on public.artists (organization_id);
create index artists_created_by_idx on public.artists (created_by);
create index artists_search_name_trgm on public.artists using gin (search_name_norm extensions.gin_trgm_ops);

create or replace function private.artists_set_search()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.search_name_norm := public.search_key(concat_ws(' ', new.name_am, new.name_en));
  return new;
end;
$$;

create trigger artists_set_search
  before insert or update of name_am, name_en on public.artists
  for each row execute function private.artists_set_search();

create trigger artists_set_updated_at
  before update on public.artists
  for each row execute function private.set_updated_at();

-- Albums --------------------------------------------------------------------------------------

create table public.albums (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  title_am text not null check (char_length(btrim(title_am)) between 1 and 200),
  title_en text check (title_en is null or char_length(title_en) <= 200),
  primary_artist_id uuid references public.artists (id) on delete set null,
  cover_path text check (cover_path is null or char_length(cover_path) <= 512),
  release_year integer check (release_year is null or release_year between 1900 and 2100),
  language public.song_language,
  copyright_owner text check (copyright_owner is null or char_length(copyright_owner) <= 200),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index albums_organization_id_idx on public.albums (organization_id);
create index albums_primary_artist_id_idx on public.albums (primary_artist_id);
create index albums_created_by_idx on public.albums (created_by);

create trigger albums_set_updated_at
  before update on public.albums
  for each row execute function private.set_updated_at();

-- Songs ---------------------------------------------------------------------------------------

create table public.songs (
  id uuid primary key default gen_random_uuid(),
  -- null = platform-owned public song
  owner_organization_id uuid references public.organizations (id) on delete cascade,
  title_am text not null check (char_length(btrim(title_am)) between 1 and 200),
  title_en text check (title_en is null or char_length(title_en) <= 200),
  transliteration text check (transliteration is null or char_length(transliteration) <= 200),
  slug text check (slug is null or slug ~ '^[a-z0-9](?:[a-z0-9-]{0,118}[a-z0-9])?$'),
  album_id uuid references public.albums (id) on delete set null,
  category_id uuid references public.categories (id) on delete set null,
  language public.song_language not null default 'am',
  key text check (key is null or char_length(key) <= 12),
  tempo integer check (tempo is null or tempo between 20 and 300),
  visibility public.song_visibility not null default 'private',
  rights_status public.rights_status not null default 'unknown',
  copyright_owner text check (copyright_owner is null or char_length(copyright_owner) <= 200),
  license_reference text check (license_reference is null or char_length(license_reference) <= 500),
  source_note text check (source_note is null or char_length(source_note) <= 1000),
  status public.song_status not null default 'draft',
  submitted_by uuid references auth.users (id) on delete set null,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  forked_from_song_id uuid references public.songs (id) on delete set null,
  -- Maintained by triggers (never written by clients):
  first_line text not null default '',
  search_title_norm text not null default '',
  search_lead_norm text not null default '',
  search_text_norm text not null default '',
  search_artist_norm text not null default '',
  search_all_norm text not null default '',
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint songs_public_requires_approval check (
    visibility = 'private'
    or (status = 'approved' and rights_status in ('permission_granted', 'public_domain'))
  )
);

comment on column public.songs.search_all_norm is
  'Search key (public.search_key) of titles, lyrics and artist names. Trigger-maintained.';

create unique index songs_org_slug_unique
  on public.songs (owner_organization_id, slug) nulls not distinct
  where slug is not null;
create index songs_owner_organization_id_idx on public.songs (owner_organization_id) where deleted_at is null;
create index songs_public_idx on public.songs (visibility, status) where deleted_at is null;
create index songs_album_id_idx on public.songs (album_id);
create index songs_category_id_idx on public.songs (category_id);
create index songs_forked_from_idx on public.songs (forked_from_song_id);
create index songs_created_by_idx on public.songs (created_by);
create index songs_submitted_by_idx on public.songs (submitted_by);
create index songs_approved_by_idx on public.songs (approved_by);
create index songs_language_idx on public.songs (language);
create index songs_created_at_idx on public.songs (created_at desc);
create index songs_search_all_trgm on public.songs using gin (search_all_norm extensions.gin_trgm_ops);
create index songs_search_title_trgm on public.songs using gin (search_title_norm extensions.gin_trgm_ops);

create trigger songs_set_updated_at
  before update on public.songs
  for each row execute function private.set_updated_at();

-- Title keys are computed on every write; the combined key is rebuilt from its parts.
create or replace function private.songs_set_search()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.search_title_norm := public.search_key(concat_ws(' ', new.title_am, new.title_en, new.transliteration));
  new.search_all_norm := btrim(concat_ws(' ', new.search_title_norm, new.search_text_norm, new.search_artist_norm));
  return new;
end;
$$;

create trigger songs_set_search
  before insert or update on public.songs
  for each row execute function private.songs_set_search();

-- Albums, categories and artists linked to a song must be the song's own or platform ones.
create or replace function private.songs_check_refs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.album_id is not null and not exists (
    select 1 from public.albums a
    where a.id = new.album_id
      and (a.organization_id is null or a.organization_id is not distinct from new.owner_organization_id)
  ) then
    raise exception 'album_not_allowed' using errcode = '42501';
  end if;
  if new.category_id is not null and not exists (
    select 1 from public.categories c
    where c.id = new.category_id
      and (c.organization_id is null or c.organization_id is not distinct from new.owner_organization_id)
  ) then
    raise exception 'category_not_allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger songs_check_refs
  before insert or update of album_id, category_id, owner_organization_id on public.songs
  for each row execute function private.songs_check_refs();

-- Song sections -------------------------------------------------------------------------------

create table public.song_sections (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs (id) on delete cascade,
  type public.section_type not null default 'verse',
  label text check (label is null or char_length(label) <= 40),
  number integer check (number is null or number between 1 and 99),
  -- Stored exactly as entered (NFC). A line containing only "---" forces a slide break.
  lyrics text not null default '' check (char_length(lyrics) <= 5000),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index song_sections_song_order_idx on public.song_sections (song_id, sort_order);

create trigger song_sections_set_updated_at
  before update on public.song_sections
  for each row execute function private.set_updated_at();

-- Song artists ----------------------------------------------------------------------------------

create table public.song_artists (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs (id) on delete cascade,
  artist_id uuid not null references public.artists (id) on delete cascade,
  role text not null default 'primary' check (role in ('primary', 'featured', 'writer', 'composer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (song_id, artist_id, role)
);

create index song_artists_artist_id_idx on public.song_artists (artist_id);

create trigger song_artists_set_updated_at
  before update on public.song_artists
  for each row execute function private.set_updated_at();

create or replace function private.song_artists_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.artists a
    join public.songs s on s.id = new.song_id
    where a.id = new.artist_id
      and a.deleted_at is null
      and (a.organization_id is null or a.organization_id is not distinct from s.owner_organization_id)
  ) then
    raise exception 'artist_not_allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger song_artists_check
  before insert or update on public.song_artists
  for each row execute function private.song_artists_check();

-- Arrangements ----------------------------------------------------------------------------------

create table public.song_arrangements (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null default 'Default' check (char_length(btrim(name)) between 1 and 80),
  -- Ordered section ids; repeats allowed ("Chorus ×3" without copying lyrics).
  sequence jsonb not null default '[]'::jsonb
    check (jsonb_typeof(sequence) = 'array' and jsonb_array_length(sequence) <= 200),
  is_default boolean not null default false,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index song_arrangements_song_id_idx on public.song_arrangements (song_id);
create index song_arrangements_organization_id_idx on public.song_arrangements (organization_id);
create index song_arrangements_created_by_idx on public.song_arrangements (created_by);
create unique index song_arrangements_one_default
  on public.song_arrangements (song_id, organization_id) where is_default;

create trigger song_arrangements_set_updated_at
  before update on public.song_arrangements
  for each row execute function private.set_updated_at();

-- Every entry in `sequence` must be a section of the same song.
create or replace function private.song_arrangements_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bad integer;
begin
  select count(*) into v_bad
  from jsonb_array_elements(new.sequence) e
  where jsonb_typeof(e) <> 'string'
     or e #>> '{}' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or not exists (
       select 1 from public.song_sections ss
       where ss.id = (e #>> '{}')::uuid and ss.song_id = new.song_id
     );
  if v_bad > 0 then
    raise exception 'arrangement_invalid_section' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger song_arrangements_check
  before insert or update of sequence, song_id on public.song_arrangements
  for each row execute function private.song_arrangements_check();

-- Favourites and recently opened songs ----------------------------------------------------------

create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  song_id uuid not null references public.songs (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, song_id)
);

create index favorites_song_id_idx on public.favorites (song_id);

create table public.recent_songs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  song_id uuid not null references public.songs (id) on delete cascade,
  last_opened_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, song_id)
);

create index recent_songs_user_opened_idx on public.recent_songs (user_id, last_opened_at desc);
create index recent_songs_song_id_idx on public.recent_songs (song_id);

create trigger recent_songs_set_updated_at
  before update on public.recent_songs
  for each row execute function private.set_updated_at();

-- Search maintenance ---------------------------------------------------------------------------
--
-- Recomputes a song's lyric/artist search keys and first line. Runs with the definer's
-- rights because clients have no privileges on these columns.

create or replace function private.refresh_song_search(p_song_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_text text;
  v_lead text;
  v_first text;
  v_artists text;
begin
  with ordered as (
    select ss.type, ss.lyrics, ss.sort_order,
           (select l from regexp_split_to_table(ss.lyrics, E'\\r?\\n') l
            where btrim(l) <> '' and btrim(l) <> '---' limit 1) as first_line
    from public.song_sections ss
    where ss.song_id = p_song_id
  )
  select
    string_agg(lyrics, E'\n' order by sort_order),
    string_agg(case when type in ('chorus', 'refrain') then lyrics else first_line end, E'\n' order by sort_order),
    (array_agg(first_line order by sort_order) filter (where first_line is not null))[1]
  into v_text, v_lead, v_first
  from ordered;

  select string_agg(concat_ws(' ', a.name_am, a.name_en), ' ')
  into v_artists
  from public.song_artists sa
  join public.artists a on a.id = sa.artist_id and a.deleted_at is null
  where sa.song_id = p_song_id;

  update public.songs
  set search_text_norm = coalesce(public.search_key(v_text), ''),
      search_lead_norm = coalesce(public.search_key(v_lead), ''),
      search_artist_norm = coalesce(public.search_key(v_artists), ''),
      first_line = coalesce(btrim(v_first), '')
  where id = p_song_id;
end;
$$;

revoke all on function private.refresh_song_search(uuid) from public;

-- Statement-level triggers with transition tables: one search refresh per song per statement
-- (save_song writes all sections in a single statement). One trigger per event is required.
create or replace function private.song_sections_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_song uuid;
begin
  for v_song in select distinct song_id from new_rows loop
    perform private.refresh_song_search(v_song);
  end loop;
  return null;
end;
$$;

create or replace function private.song_sections_after_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_song uuid;
begin
  for v_song in select distinct o.song_id from old_rows o
                where exists (select 1 from public.songs s where s.id = o.song_id) loop
    perform private.refresh_song_search(v_song);
  end loop;
  return null;
end;
$$;

create or replace function private.song_sections_after_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_song uuid;
begin
  for v_song in select distinct song_id from (
                  select song_id from new_rows union select song_id from old_rows) c loop
    perform private.refresh_song_search(v_song);
  end loop;
  return null;
end;
$$;

create trigger song_sections_search_insert
  after insert on public.song_sections
  referencing new table as new_rows
  for each statement execute function private.song_sections_after_insert();

create trigger song_sections_search_update
  after update on public.song_sections
  referencing new table as new_rows old table as old_rows
  for each statement execute function private.song_sections_after_update();

create trigger song_sections_search_delete
  after delete on public.song_sections
  referencing old table as old_rows
  for each statement execute function private.song_sections_after_delete();

create or replace function private.song_artists_after_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform private.refresh_song_search(new.song_id);
  end if;
  if tg_op in ('DELETE', 'UPDATE') and exists (select 1 from public.songs s where s.id = old.song_id) then
    perform private.refresh_song_search(old.song_id);
  end if;
  return null;
end;
$$;

create trigger song_artists_search
  after insert or update or delete on public.song_artists
  for each row execute function private.song_artists_after_change();

create or replace function private.artists_after_rename()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_song uuid;
begin
  for v_song in select distinct sa.song_id from public.song_artists sa where sa.artist_id = new.id loop
    perform private.refresh_song_search(v_song);
  end loop;
  return null;
end;
$$;

create trigger artists_after_rename
  after update of name_am, name_en, deleted_at on public.artists
  for each row execute function private.artists_after_rename();

revoke all on function private.artists_set_search() from public;
revoke all on function private.songs_set_search() from public;
revoke all on function private.songs_check_refs() from public;
revoke all on function private.song_artists_check() from public;
revoke all on function private.song_arrangements_check() from public;
revoke all on function private.song_sections_after_insert() from public;
revoke all on function private.song_sections_after_update() from public;
revoke all on function private.song_sections_after_delete() from public;
revoke all on function private.song_artists_after_change() from public;
revoke all on function private.artists_after_rename() from public;

-- Permission helpers ----------------------------------------------------------------------------

create or replace function private.can_edit_song(p_song_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.songs s
    where s.id = p_song_id
      and s.deleted_at is null
      and s.owner_organization_id is not null
      and private.is_org_editor(s.owner_organization_id)
  );
$$;

revoke all on function private.can_edit_song(uuid) from public;
grant execute on function private.can_edit_song(uuid) to anon, authenticated, service_role;
