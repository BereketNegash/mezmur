-- M3: church creation, invite preview, services (Sunday plans) and their items.

-- Church creation ------------------------------------------------------------------------------
--
-- Creates a church organization with the caller as its owner. Membership rows can't be
-- inserted through the API, so this runs with definer rights after checking the caller.

create or replace function public.create_church(
  p_name text,
  p_city text default null,
  p_country text default null,
  p_default_locale text default 'am'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := btrim(coalesce(p_name, ''));
  v_slug text;
  v_org uuid;
  v_owned integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 120 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if coalesce(p_default_locale, 'am') not in ('am', 'en') then
    raise exception 'invalid_locale' using errcode = '22023';
  end if;

  -- Abuse guard (plan limits arrive with billing in M5).
  select count(*) into v_owned
  from public.organizations o
  join public.organization_members m on m.organization_id = o.id
  where m.user_id = v_uid and m.role = 'owner' and o.type = 'church' and o.deleted_at is null;
  if v_owned >= 10 then
    raise exception 'too_many_churches' using errcode = '54000';
  end if;

  -- Non-identifying, unique slug.
  loop
    v_slug := 'c-' || encode(extensions.gen_random_bytes(5), 'hex');
    exit when not exists (select 1 from public.organizations where slug = v_slug);
  end loop;

  insert into public.organizations (name, slug, type, city, country, default_locale, created_by)
  values (v_name, v_slug, 'church', nullif(btrim(p_city), ''), nullif(btrim(p_country), ''),
          coalesce(p_default_locale, 'am'), v_uid)
  returning id into v_org;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org, v_uid, 'owner');

  return v_org;
end;
$$;

revoke all on function public.create_church(text, text, text, text) from public, anon;
grant execute on function public.create_church(text, text, text, text) to authenticated, service_role;

-- Invite preview -------------------------------------------------------------------------------
--
-- What an invite link shows before accepting: the church name and role. The token is the
-- secret; nothing else about the organization or its invites is revealed.

create or replace function public.invite_preview(p_token text)
returns table (organization_name text, role public.org_role, email text, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name,
         i.role,
         i.email,
         case
           when i.revoked_at is not null then 'revoked'
           when i.accepted_at is not null then 'accepted'
           when i.expires_at <= now() then 'expired'
           else 'open'
         end
  from public.organization_invites i
  join public.organizations o on o.id = i.organization_id and o.deleted_at is null
  where p_token is not null
    and char_length(p_token) between 32 and 256
    and i.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
$$;

revoke all on function public.invite_preview(text) from public;
grant execute on function public.invite_preview(text) to anon, authenticated, service_role;

-- Services -------------------------------------------------------------------------------------

create type public.service_status as enum ('draft', 'ready');
create type public.service_item_kind as enum ('song', 'custom', 'scripture', 'announcement', 'blank');

create table public.services (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  service_date date,
  notes text check (notes is null or char_length(notes) <= 4000),
  status public.service_status not null default 'draft',
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index services_org_date_idx on public.services (organization_id, service_date desc) where deleted_at is null;
create index services_created_by_idx on public.services (created_by);

create trigger services_set_updated_at
  before update on public.services
  for each row execute function private.set_updated_at();

create table public.service_items (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  sort_order integer not null default 0,
  kind public.service_item_kind not null,
  song_id uuid references public.songs (id) on delete set null,
  arrangement_id uuid references public.song_arrangements (id) on delete set null,
  -- "Just one section" of a song (e.g. only the chorus).
  section_id uuid references public.song_sections (id) on delete set null,
  -- custom / scripture / announcement: { title, text, reference }
  custom_content jsonb not null default '{}'::jsonb check (jsonb_typeof(custom_content) = 'object'),
  -- Organization theme override (themes table arrives later in M3).
  theme_override_id uuid,
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index service_items_service_order_idx on public.service_items (service_id, sort_order);
create index service_items_song_id_idx on public.service_items (song_id);
create index service_items_arrangement_id_idx on public.service_items (arrangement_id);
create index service_items_section_id_idx on public.service_items (section_id);

create trigger service_items_set_updated_at
  before update on public.service_items
  for each row execute function private.set_updated_at();

-- A service may only use songs its church owns or approved public songs, arrangements of
-- that song for that church, and sections of that song.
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
  return new;
end;
$$;

create trigger service_items_check
  before insert or update on public.service_items
  for each row execute function private.service_items_check();

revoke all on function private.service_items_check() from public;

-- Who plans services: owner, admin, worship leader. Everyone in the church reads them.
create or replace function private.can_edit_service(p_service_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.services s
    where s.id = p_service_id and s.deleted_at is null and private.is_org_editor(s.organization_id)
  );
$$;

revoke all on function private.can_edit_service(uuid) from public;
grant execute on function private.can_edit_service(uuid) to authenticated, service_role;

-- Privileges and RLS ---------------------------------------------------------------------------

revoke all on table public.services, public.service_items from anon, authenticated;
grant all on table public.services, public.service_items to service_role;

grant select on table public.services to authenticated;
grant insert (id, organization_id, title, service_date, notes, status) on table public.services to authenticated;
grant update (title, service_date, notes, status) on table public.services to authenticated;

grant select, delete on table public.service_items to authenticated;
grant insert (id, service_id, sort_order, kind, song_id, arrangement_id, section_id, custom_content, theme_override_id, notes)
  on table public.service_items to authenticated;
grant update (sort_order, kind, song_id, arrangement_id, section_id, custom_content, theme_override_id, notes)
  on table public.service_items to authenticated;

alter table public.services enable row level security;
alter table public.service_items enable row level security;

create policy "services: members read"
  on public.services for select to authenticated
  using (deleted_at is null and private.is_org_member(organization_id));
create policy "services: planners create"
  on public.services for insert to authenticated
  with check (private.is_org_editor(organization_id));
create policy "services: planners update"
  on public.services for update to authenticated
  using (deleted_at is null and private.is_org_editor(organization_id))
  with check (private.is_org_editor(organization_id));

create policy "service_items: readable with the service"
  on public.service_items for select to authenticated
  using (exists (select 1 from public.services s where s.id = service_id));
create policy "service_items: planners insert"
  on public.service_items for insert to authenticated
  with check (private.can_edit_service(service_id));
create policy "service_items: planners update"
  on public.service_items for update to authenticated
  using (private.can_edit_service(service_id))
  with check (private.can_edit_service(service_id));
create policy "service_items: planners delete"
  on public.service_items for delete to authenticated
  using (private.can_edit_service(service_id));

-- save_service: one atomic write with a last-write-wins conflict check -----------------------
--
-- Payload: { id, organization_id, title, service_date, notes, status,
--            items: [{ id, kind, song_id, arrangement_id, section_id, custom_content, notes }] }
-- p_expected_updated_at: the version the editor started from; a newer version on the
-- server raises service_conflict unless p_force (Spec §9.4).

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
    (id, service_id, sort_order, kind, song_id, arrangement_id, section_id, custom_content, notes)
  select (e ->> 'id')::uuid, v_id, (o - 1)::integer,
         (e ->> 'kind')::public.service_item_kind,
         nullif(e ->> 'song_id', '')::uuid,
         nullif(e ->> 'arrangement_id', '')::uuid,
         nullif(e ->> 'section_id', '')::uuid,
         coalesce(e -> 'custom_content', '{}'::jsonb),
         nullif(btrim(e ->> 'notes'), '')
  from jsonb_array_elements(v_items) with ordinality as t(e, o)
  on conflict (id) do update
    set sort_order = excluded.sort_order, kind = excluded.kind, song_id = excluded.song_id,
        arrangement_id = excluded.arrangement_id, section_id = excluded.section_id,
        custom_content = excluded.custom_content, notes = excluded.notes
    where si.service_id = v_id;

  select coalesce(array_agg((e ->> 'id')::uuid), '{}') into v_ids from jsonb_array_elements(v_items) e;
  delete from public.service_items si where si.service_id = v_id and not (si.id = any (v_ids));

  select s.updated_at into v_updated from public.services s where s.id = v_id;
  return jsonb_build_object('id', v_id, 'updated_at', v_updated);
end;
$$;

revoke all on function public.save_service(jsonb, timestamptz, boolean) from public, anon;
grant execute on function public.save_service(jsonb, timestamptz, boolean) to authenticated, service_role;

-- copy_service: "copy last Sunday" ------------------------------------------------------------

create or replace function public.copy_service(p_service_id uuid, p_title text default null, p_date date default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_source public.services%rowtype;
  v_new uuid := gen_random_uuid();
begin
  select * into v_source from public.services s where s.id = p_service_id;
  if not found then
    raise exception 'service_not_found' using errcode = 'P0002';
  end if;
  insert into public.services (id, organization_id, title, service_date, notes, status)
  values (v_new, v_source.organization_id, coalesce(nullif(btrim(p_title), ''), v_source.title),
          p_date, v_source.notes, 'draft');
  insert into public.service_items (service_id, sort_order, kind, song_id, arrangement_id, section_id, custom_content, theme_override_id, notes)
  select v_new, si.sort_order, si.kind, si.song_id, si.arrangement_id, si.section_id, si.custom_content, si.theme_override_id, si.notes
  from public.service_items si
  where si.service_id = p_service_id and (si.kind <> 'song' or si.song_id is not null);
  return v_new;
end;
$$;

revoke all on function public.copy_service(uuid, text, date) from public, anon;
grant execute on function public.copy_service(uuid, text, date) to authenticated, service_role;

-- delete_service: soft delete --------------------------------------------------------------------

create or replace function public.delete_service(p_service_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_edit_service(p_service_id) then
    raise exception 'service_not_editable' using errcode = '42501';
  end if;
  update public.services set deleted_at = now() where id = p_service_id and deleted_at is null;
end;
$$;

revoke all on function public.delete_service(uuid) from public, anon;
grant execute on function public.delete_service(uuid) to authenticated, service_role;
