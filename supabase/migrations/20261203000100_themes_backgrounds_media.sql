-- M3: organization themes, uploaded backgrounds, background favourites, church logo/default
-- theme, a theme per service item, and the private media bucket (Spec §5, §6, §9.7).

-- Who may present (and so save themes, favourites and singing orders): editors + operators.
create or replace function private.is_org_presenter(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_org_role(org, array['owner', 'admin', 'worship_leader', 'operator']::public.org_role[]);
$$;

revoke all on function private.is_org_presenter(uuid) from public;
grant execute on function private.is_org_presenter(uuid) to authenticated, service_role;

-- Themes --------------------------------------------------------------------------------------

create table public.themes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  -- Validated by the app (Zod `themeSchema`); the database only bounds its shape and size.
  settings jsonb not null check (jsonb_typeof(settings) = 'object' and pg_column_size(settings) <= 16384),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index themes_org_idx on public.themes (organization_id, name);
create index themes_created_by_idx on public.themes (created_by);

create trigger themes_set_updated_at
  before update on public.themes
  for each row execute function private.set_updated_at();

-- Uploaded backgrounds (built-ins are code: lib/presentation/backgrounds.ts) ------------------

create type public.background_kind as enum ('image', 'video');

create table public.backgrounds (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  kind public.background_kind not null,
  -- "<organization id>/backgrounds/<file>" in the private `org-media` bucket.
  storage_path text not null unique check (char_length(storage_path) <= 512),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm')),
  file_size bigint not null check (file_size > 0 and file_size <= 52428800),
  category text check (category is null or char_length(category) <= 40),
  license_note text check (license_note is null or char_length(license_note) <= 500),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (split_part(storage_path, '/', 1) = organization_id::text and split_part(storage_path, '/', 2) = 'backgrounds')
);

create index backgrounds_org_idx on public.backgrounds (organization_id, created_at desc);
create index backgrounds_created_by_idx on public.backgrounds (created_by);

create trigger backgrounds_set_updated_at
  before update on public.backgrounds
  for each row execute function private.set_updated_at();

-- Favourite backgrounds per organization (a built-in id or "upload:<uuid>").
create table public.background_favorites (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  background_ref text not null check (background_ref ~ '^(upload:[0-9a-f-]{36}|[a-z0-9-]{1,64})$'),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (organization_id, background_ref)
);

create index background_favorites_created_by_idx on public.background_favorites (created_by);

-- Church default theme + theme per service item -----------------------------------------------

alter table public.organizations
  add column default_theme_id uuid references public.themes (id) on delete set null;
create index organizations_default_theme_idx on public.organizations (default_theme_id);

alter table public.service_items
  add constraint service_items_theme_override_fk
  foreign key (theme_override_id) references public.themes (id) on delete set null;
create index service_items_theme_override_idx on public.service_items (theme_override_id);

-- A default theme must be the organization's own.
create or replace function private.organizations_default_theme_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.default_theme_id is not null and not exists (
    select 1 from public.themes t where t.id = new.default_theme_id and t.organization_id = new.id
  ) then
    raise exception 'theme_not_allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.organizations_default_theme_check() from public;

create trigger organizations_default_theme_check
  before insert or update of default_theme_id on public.organizations
  for each row execute function private.organizations_default_theme_check();

-- Service items: the existing integrity check now also covers the theme.
create or replace function private.service_items_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select s.organization_id into v_org from public.services s where s.id = new.service_id;
  if new.kind = 'song' and new.song_id is null then
    raise exception 'song_required' using errcode = '22023';
  end if;
  if new.song_id is not null and not exists (
    select 1 from public.songs so
    where so.id = new.song_id and so.deleted_at is null
      and (so.owner_organization_id = v_org or (so.visibility = 'public' and so.status = 'approved'))
  ) then
    raise exception 'song_not_allowed' using errcode = '42501';
  end if;
  if new.arrangement_id is not null and not exists (
    select 1 from public.song_arrangements a
    where a.id = new.arrangement_id and a.song_id = new.song_id and a.organization_id = v_org
  ) then
    raise exception 'arrangement_not_allowed' using errcode = '42501';
  end if;
  if new.section_id is not null and not exists (
    select 1 from public.song_sections ss where ss.id = new.section_id and ss.song_id = new.song_id
  ) then
    raise exception 'section_not_allowed' using errcode = '42501';
  end if;
  if new.theme_override_id is not null and not exists (
    select 1 from public.themes t where t.id = new.theme_override_id and t.organization_id = v_org
  ) then
    raise exception 'theme_not_allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- save_service: now also writes each item's theme.
create or replace function public.save_service(
  p_service jsonb,
  p_expected_updated_at timestamptz default null,
  p_force boolean default false
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_org uuid;
  v_items jsonb := coalesce(p_service -> 'items', '[]'::jsonb);
  v_current timestamptz;
  v_ids uuid[];
  v_updated timestamptz;
begin
  begin
    v_id := (p_service ->> 'id')::uuid;
    v_org := (p_service ->> 'organization_id')::uuid;
  exception when invalid_text_representation then
    raise exception 'invalid_service' using errcode = '22023';
  end;
  if v_id is null or v_org is null or jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) > 200 then
    raise exception 'invalid_service' using errcode = '22023';
  end if;

  select s.updated_at into v_current from public.services s where s.id = v_id;
  if found then
    if not p_force and p_expected_updated_at is not null and v_current > p_expected_updated_at then
      raise exception 'service_conflict' using errcode = '40001';
    end if;
    update public.services set
      title = btrim(p_service ->> 'title'),
      service_date = nullif(p_service ->> 'service_date', '')::date,
      notes = nullif(btrim(p_service ->> 'notes'), ''),
      status = coalesce(nullif(p_service ->> 'status', ''), 'draft')::public.service_status
    where id = v_id and organization_id = v_org;
    if not found then
      raise exception 'service_not_editable' using errcode = '42501';
    end if;
  else
    insert into public.services (id, organization_id, title, service_date, notes, status)
    values (
      v_id, v_org, btrim(p_service ->> 'title'),
      nullif(p_service ->> 'service_date', '')::date,
      nullif(btrim(p_service ->> 'notes'), ''),
      coalesce(nullif(p_service ->> 'status', ''), 'draft')::public.service_status
    );
  end if;

  insert into public.service_items as si
    (id, service_id, sort_order, kind, song_id, arrangement_id, section_id, custom_content, theme_override_id, notes)
  select (e ->> 'id')::uuid, v_id, (o - 1)::integer,
         (e ->> 'kind')::public.service_item_kind,
         nullif(e ->> 'song_id', '')::uuid,
         nullif(e ->> 'arrangement_id', '')::uuid,
         nullif(e ->> 'section_id', '')::uuid,
         coalesce(e -> 'custom_content', '{}'::jsonb),
         nullif(e ->> 'theme_override_id', '')::uuid,
         nullif(btrim(e ->> 'notes'), '')
  from jsonb_array_elements(v_items) with ordinality as t(e, o)
  on conflict (id) do update
    set sort_order = excluded.sort_order, kind = excluded.kind, song_id = excluded.song_id,
        arrangement_id = excluded.arrangement_id, section_id = excluded.section_id,
        custom_content = excluded.custom_content, theme_override_id = excluded.theme_override_id,
        notes = excluded.notes
    where si.service_id = v_id;

  select coalesce(array_agg((e ->> 'id')::uuid), '{}') into v_ids from jsonb_array_elements(v_items) e;
  delete from public.service_items si where si.service_id = v_id and not (si.id = any (v_ids));

  select s.updated_at into v_updated from public.services s where s.id = v_id;
  return jsonb_build_object('id', v_id, 'updated_at', v_updated);
end;
$$;

-- Grants + RLS --------------------------------------------------------------------------------

revoke all on table public.themes, public.backgrounds, public.background_favorites from anon, authenticated;
grant all on table public.themes, public.backgrounds, public.background_favorites to service_role;

grant select, delete on table public.themes to authenticated;
grant insert (id, organization_id, name, settings) on table public.themes to authenticated;
grant update (name, settings) on table public.themes to authenticated;

-- Background rows are written by the server after it has checked the uploaded file.
grant select, delete on table public.backgrounds to authenticated;
grant update (name, category, license_note) on table public.backgrounds to authenticated;

grant select, insert (organization_id, background_ref), delete on table public.background_favorites to authenticated;

grant update (default_theme_id) on table public.organizations to authenticated;

alter table public.themes enable row level security;
alter table public.backgrounds enable row level security;
alter table public.background_favorites enable row level security;

create policy "themes: members read"
  on public.themes for select to authenticated
  using (private.is_org_member(organization_id));
create policy "themes: presenters insert"
  on public.themes for insert to authenticated
  with check (private.is_org_presenter(organization_id));
create policy "themes: presenters update"
  on public.themes for update to authenticated
  using (private.is_org_presenter(organization_id))
  with check (private.is_org_presenter(organization_id));
create policy "themes: presenters delete"
  on public.themes for delete to authenticated
  using (private.is_org_presenter(organization_id));

create policy "backgrounds: members read"
  on public.backgrounds for select to authenticated
  using (private.is_org_member(organization_id));
create policy "backgrounds: editors update"
  on public.backgrounds for update to authenticated
  using (private.is_org_editor(organization_id))
  with check (private.is_org_editor(organization_id));
create policy "backgrounds: editors delete"
  on public.backgrounds for delete to authenticated
  using (private.is_org_editor(organization_id));

create policy "background favorites: members read"
  on public.background_favorites for select to authenticated
  using (private.is_org_member(organization_id));
create policy "background favorites: presenters add"
  on public.background_favorites for insert to authenticated
  with check (private.is_org_presenter(organization_id));
create policy "background favorites: presenters remove"
  on public.background_favorites for delete to authenticated
  using (private.is_org_presenter(organization_id));

-- Storage: private bucket, one folder per organization ----------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'org-media', 'org-media', false, 52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- "<org uuid>/<folder>/<file>" → org uuid (null for anything else).
create or replace function private.media_org(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(p_name, '/', 1)::uuid
  end;
$$;

revoke all on function private.media_org(text) from public;
grant execute on function private.media_org(text) to authenticated, service_role;

create policy "org-media: members read"
  on storage.objects for select to authenticated
  using (bucket_id = 'org-media' and private.is_org_member(private.media_org(name)));

-- Backgrounds: editors. Logo: owners and admins (who may change church settings).
create policy "org-media: upload into own church folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'org-media'
    and (
      (split_part(name, '/', 2) = 'backgrounds' and private.is_org_editor(private.media_org(name)))
      or (split_part(name, '/', 2) = 'logo'
          and private.has_org_role(private.media_org(name), array['owner', 'admin']::public.org_role[]))
    )
  );

create policy "org-media: remove from own church folder"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'org-media'
    and (
      (split_part(name, '/', 2) = 'backgrounds' and private.is_org_editor(private.media_org(name)))
      or (split_part(name, '/', 2) = 'logo'
          and private.has_org_role(private.media_org(name), array['owner', 'admin']::public.org_role[]))
    )
  );
