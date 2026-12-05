-- ============================================================================================
-- Sermon verses (step 1): a church's own lists of Bible verses for a sermon, typed or pasted
-- by the presenter. There is no built-in Bible: every word comes from the church.
--
-- verse_lists       one list ("Sunday Dec 7 – Hope"), owned by a workspace, with its slide
--                   settings (used by the slide splitter in step 2)
-- verse_list_items  one verse per row, in the preacher's order; `reference` is the verse's
--                   own reference ("ሮሜ 5፥3"), `verse_number` the small number shown on slides
--
-- Same permissions as services: everyone in the church reads; owner, admin and worship
-- leader create and edit.
-- ============================================================================================

create table public.verse_lists (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  -- auto: as many whole verses per slide as fit; fixed: `verses_per_slide` each.
  slide_mode text not null default 'auto' check (slide_mode in ('auto', 'fixed')),
  verses_per_slide smallint not null default 2 check (verses_per_slide between 1 and 6),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index verse_lists_org_updated_idx on public.verse_lists (organization_id, updated_at desc)
  where deleted_at is null;
create index verse_lists_created_by_idx on public.verse_lists (created_by);

create trigger verse_lists_set_updated_at
  before update on public.verse_lists
  for each row execute function private.set_updated_at();

create table public.verse_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.verse_lists (id) on delete cascade,
  sort_order integer not null default 0,
  reference text not null default '' check (char_length(reference) <= 120),
  verse_number smallint check (verse_number is null or verse_number between 1 and 999),
  text text not null check (char_length(btrim(text)) between 1 and 4000),
  -- Presenter's slide adjustments (step 2): auto, start a new slide here, or keep with the
  -- verse before.
  break_before text not null default 'auto' check (break_before in ('auto', 'before', 'join')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index verse_list_items_list_order_idx on public.verse_list_items (list_id, sort_order);

create trigger verse_list_items_set_updated_at
  before update on public.verse_list_items
  for each row execute function private.set_updated_at();

create or replace function private.can_edit_verse_list(p_list_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.verse_lists l
    where l.id = p_list_id and l.deleted_at is null and private.is_org_editor(l.organization_id)
  );
$$;

revoke all on function private.can_edit_verse_list(uuid) from public;
grant execute on function private.can_edit_verse_list(uuid) to authenticated, service_role;

-- Privileges and RLS ---------------------------------------------------------------------------

revoke all on table public.verse_lists, public.verse_list_items from anon, authenticated;
grant all on table public.verse_lists, public.verse_list_items to service_role;

grant select on table public.verse_lists to authenticated;
grant insert (id, organization_id, title, slide_mode, verses_per_slide)
  on table public.verse_lists to authenticated;
grant update (title, slide_mode, verses_per_slide) on table public.verse_lists to authenticated;

grant select, delete on table public.verse_list_items to authenticated;
grant insert (id, list_id, sort_order, reference, verse_number, text, break_before)
  on table public.verse_list_items to authenticated;
grant update (sort_order, reference, verse_number, text, break_before)
  on table public.verse_list_items to authenticated;

alter table public.verse_lists enable row level security;
alter table public.verse_list_items enable row level security;

create policy "verse_lists: members read"
  on public.verse_lists for select to authenticated
  using (deleted_at is null and private.is_org_member(organization_id));
create policy "verse_lists: editors create"
  on public.verse_lists for insert to authenticated
  with check (private.is_org_editor(organization_id));
create policy "verse_lists: editors update"
  on public.verse_lists for update to authenticated
  using (deleted_at is null and private.is_org_editor(organization_id))
  with check (private.is_org_editor(organization_id));

create policy "verse_list_items: readable with the list"
  on public.verse_list_items for select to authenticated
  using (exists (select 1 from public.verse_lists l where l.id = list_id));
create policy "verse_list_items: editors insert"
  on public.verse_list_items for insert to authenticated
  with check (private.can_edit_verse_list(list_id));
create policy "verse_list_items: editors update"
  on public.verse_list_items for update to authenticated
  using (private.can_edit_verse_list(list_id))
  with check (private.can_edit_verse_list(list_id));
create policy "verse_list_items: editors delete"
  on public.verse_list_items for delete to authenticated
  using (private.can_edit_verse_list(list_id));

-- save_verse_list: one atomic write with a last-write-wins conflict check ---------------------
--
-- Payload: { id, organization_id, title, slide_mode, verses_per_slide,
--            items: [{ id, reference, verse_number, text, break_before }] }   (max 500 verses)
-- p_expected_updated_at: the version the editor started from; a newer version on the server
-- raises verse_list_conflict unless p_force.

create or replace function public.save_verse_list(
  p_list jsonb,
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
  v_items jsonb := coalesce(p_list -> 'items', '[]'::jsonb);
  v_current timestamptz;
  v_ids uuid[];
  v_updated timestamptz;
begin
  begin
    v_id := (p_list ->> 'id')::uuid;
    v_org := (p_list ->> 'organization_id')::uuid;
  exception when invalid_text_representation then
    raise exception 'invalid_verse_list' using errcode = '22023';
  end;
  if v_id is null or v_org is null or jsonb_typeof(v_items) <> 'array'
     or jsonb_array_length(v_items) > 500 then
    raise exception 'invalid_verse_list' using errcode = '22023';
  end if;

  select l.updated_at into v_current from public.verse_lists l where l.id = v_id;
  if found then
    if not p_force and p_expected_updated_at is not null and v_current > p_expected_updated_at then
      raise exception 'verse_list_conflict' using errcode = '40001';
    end if;
    update public.verse_lists set
      title = btrim(p_list ->> 'title'),
      slide_mode = coalesce(nullif(p_list ->> 'slide_mode', ''), 'auto'),
      verses_per_slide = coalesce(nullif(p_list ->> 'verses_per_slide', '')::smallint, 2)
    where id = v_id and organization_id = v_org;
    if not found then
      raise exception 'verse_list_not_editable' using errcode = '42501';
    end if;
  else
    insert into public.verse_lists (id, organization_id, title, slide_mode, verses_per_slide)
    values (
      v_id, v_org, btrim(p_list ->> 'title'),
      coalesce(nullif(p_list ->> 'slide_mode', ''), 'auto'),
      coalesce(nullif(p_list ->> 'verses_per_slide', '')::smallint, 2)
    );
  end if;

  insert into public.verse_list_items as vi
    (id, list_id, sort_order, reference, verse_number, text, break_before)
  select (e ->> 'id')::uuid, v_id, (o - 1)::integer,
         coalesce(btrim(e ->> 'reference'), ''),
         nullif(e ->> 'verse_number', '')::smallint,
         btrim(e ->> 'text'),
         coalesce(nullif(e ->> 'break_before', ''), 'auto')
  from jsonb_array_elements(v_items) with ordinality as t(e, o)
  on conflict (id) do update
    set sort_order = excluded.sort_order, reference = excluded.reference,
        verse_number = excluded.verse_number, text = excluded.text,
        break_before = excluded.break_before
    where vi.list_id = v_id;

  select coalesce(array_agg((e ->> 'id')::uuid), '{}') into v_ids from jsonb_array_elements(v_items) e;
  delete from public.verse_list_items vi where vi.list_id = v_id and not (vi.id = any (v_ids));

  select l.updated_at into v_updated from public.verse_lists l where l.id = v_id;
  return jsonb_build_object('id', v_id, 'updated_at', v_updated);
end;
$$;

revoke all on function public.save_verse_list(jsonb, timestamptz, boolean) from public, anon;
grant execute on function public.save_verse_list(jsonb, timestamptz, boolean) to authenticated, service_role;

-- copy_verse_list: reuse a list (e.g. for another sermon) -------------------------------------

create or replace function public.copy_verse_list(p_list_id uuid, p_title text default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_source public.verse_lists%rowtype;
  v_new uuid := gen_random_uuid();
begin
  select * into v_source from public.verse_lists l where l.id = p_list_id;
  if not found then
    raise exception 'verse_list_not_found' using errcode = 'P0002';
  end if;
  insert into public.verse_lists (id, organization_id, title, slide_mode, verses_per_slide)
  values (v_new, v_source.organization_id,
          left(coalesce(nullif(btrim(p_title), ''), v_source.title), 160),
          v_source.slide_mode, v_source.verses_per_slide);
  insert into public.verse_list_items (list_id, sort_order, reference, verse_number, text, break_before)
  select v_new, vi.sort_order, vi.reference, vi.verse_number, vi.text, vi.break_before
  from public.verse_list_items vi
  where vi.list_id = p_list_id;
  return v_new;
end;
$$;

revoke all on function public.copy_verse_list(uuid, text) from public, anon;
grant execute on function public.copy_verse_list(uuid, text) to authenticated, service_role;

-- delete_verse_list: soft delete ----------------------------------------------------------------

create or replace function public.delete_verse_list(p_list_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_edit_verse_list(p_list_id) then
    raise exception 'verse_list_not_editable' using errcode = '42501';
  end if;
  update public.verse_lists set deleted_at = now() where id = p_list_id and deleted_at is null;
end;
$$;

revoke all on function public.delete_verse_list(uuid) from public, anon;
grant execute on function public.delete_verse_list(uuid) to authenticated, service_role;
