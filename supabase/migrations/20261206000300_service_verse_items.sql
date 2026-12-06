-- ============================================================================================
-- Sermon verses (step 4): service items that show a verse list.
--
-- service_items.verse_list_id   the list a 'verses' item shows. The list must belong to the
--                               service's church and not be deleted when the item is added or
--                               pointed at another list. A list deleted later stays referenced
--                               (the planner and the studio skip it); removing it for good
--                               clears the reference.
-- ============================================================================================

alter table public.service_items
  add column verse_list_id uuid references public.verse_lists (id) on delete set null;

create index service_items_verse_list_id_idx on public.service_items (verse_list_id);

grant insert (verse_list_id) on table public.service_items to authenticated;
grant update (verse_list_id) on table public.service_items to authenticated;

-- Service items: the integrity check now also covers verse lists.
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
  -- Verse lists: only on 'verses' items, only the service's own church's lists. save_service
  -- upserts, so an INSERT may be a re-save of an existing item: what that item already
  -- points at (a list deleted since, or none after the list was removed for good) may stay.
  if tg_op = 'INSERT' and new.kind = 'verses' and new.verse_list_id is null and not exists (
    select 1 from public.service_items si
    where si.id = new.id and si.kind = 'verses' and si.verse_list_id is null
  ) then
    raise exception 'verse_list_required' using errcode = '22023';
  end if;
  if new.verse_list_id is not null and new.kind <> 'verses' then
    raise exception 'verse_list_not_allowed' using errcode = '42501';
  end if;
  if new.verse_list_id is not null and not exists (
    select 1 from public.verse_lists l
    where l.id = new.verse_list_id and l.organization_id = v_org
      and (l.deleted_at is null or exists (
        select 1 from public.service_items si
        where si.id = new.id and si.verse_list_id = new.verse_list_id
      ))
  ) then
    raise exception 'verse_list_not_allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- save_service: now also writes each item's verse list.
--
-- Payload: { id, organization_id, title, service_date, notes, status,
--            items: [{ id, kind, song_id, arrangement_id, section_id, verse_list_id,
--                      custom_content, theme_override_id, notes }] }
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
    (id, service_id, sort_order, kind, song_id, arrangement_id, section_id, verse_list_id,
     custom_content, theme_override_id, notes)
  select (e ->> 'id')::uuid, v_id, (o - 1)::integer,
         (e ->> 'kind')::public.service_item_kind,
         nullif(e ->> 'song_id', '')::uuid,
         nullif(e ->> 'arrangement_id', '')::uuid,
         nullif(e ->> 'section_id', '')::uuid,
         nullif(e ->> 'verse_list_id', '')::uuid,
         coalesce(e -> 'custom_content', '{}'::jsonb),
         nullif(e ->> 'theme_override_id', '')::uuid,
         nullif(btrim(e ->> 'notes'), '')
  from jsonb_array_elements(v_items) with ordinality as t(e, o)
  on conflict (id) do update
    set sort_order = excluded.sort_order, kind = excluded.kind, song_id = excluded.song_id,
        arrangement_id = excluded.arrangement_id, section_id = excluded.section_id,
        verse_list_id = excluded.verse_list_id,
        custom_content = excluded.custom_content, theme_override_id = excluded.theme_override_id,
        notes = excluded.notes
    where si.service_id = v_id;

  select coalesce(array_agg((e ->> 'id')::uuid), '{}') into v_ids from jsonb_array_elements(v_items) e;
  delete from public.service_items si where si.service_id = v_id and not (si.id = any (v_ids));

  select s.updated_at into v_updated from public.services s where s.id = v_id;
  return jsonb_build_object('id', v_id, 'updated_at', v_updated);
end;
$$;

-- copy_service: also copies verse list items (the copy shows the same lists; a list that was
-- deleted since is left out, like a deleted song).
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
  insert into public.service_items
    (service_id, sort_order, kind, song_id, arrangement_id, section_id, verse_list_id,
     custom_content, theme_override_id, notes)
  select v_new, si.sort_order, si.kind, si.song_id, si.arrangement_id, si.section_id,
         si.verse_list_id, si.custom_content, si.theme_override_id, si.notes
  from public.service_items si
  where si.service_id = p_service_id
    and (si.kind <> 'song' or si.song_id is not null)
    and (si.kind <> 'verses' or exists (
      select 1 from public.verse_lists l where l.id = si.verse_list_id and l.deleted_at is null
    ));
  return v_new;
end;
$$;
