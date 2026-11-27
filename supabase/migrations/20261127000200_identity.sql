-- M0 identity and tenancy tables (Spec §5 "Identity and tenancy").

-- Profiles -------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  avatar_path text check (avatar_path is null or char_length(avatar_path) <= 512),
  preferred_locale public.app_locale not null default 'am',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'One row per auth user. Created by private.handle_new_user().';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Organizations ------------------------------------------------------------------------

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  slug text not null unique
    check (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$'),
  logo_path text check (logo_path is null or char_length(logo_path) <= 512),
  country text check (country is null or char_length(country) <= 80),
  city text check (city is null or char_length(city) <= 120),
  default_locale public.app_locale not null default 'am',
  description text check (description is null or char_length(description) <= 2000),
  type public.org_type not null default 'church',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.organizations is
  'Tenants. Every user gets a personal organization at sign-up; churches are type = church.';

create index organizations_type_idx on public.organizations (type);
create index organizations_created_by_idx on public.organizations (created_by);
create index organizations_deleted_at_idx on public.organizations (deleted_at) where deleted_at is null;

create trigger organizations_set_updated_at
  before update on public.organizations
  for each row execute function private.set_updated_at();

-- Organization members -------------------------------------------------------------------

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.org_role not null default 'member',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index organization_members_user_id_idx on public.organization_members (user_id);
create index organization_members_org_role_idx on public.organization_members (organization_id, role);

create trigger organization_members_set_updated_at
  before update on public.organization_members
  for each row execute function private.set_updated_at();

-- Organization invites -------------------------------------------------------------------

create table public.organization_invites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.org_role not null default 'member' check (role <> 'owner'),
  -- SHA-256 (hex) of the invite token. The raw token only ever exists in the invite link.
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index organization_invites_org_idx on public.organization_invites (organization_id);
create index organization_invites_email_idx on public.organization_invites (email);
create index organization_invites_invited_by_idx on public.organization_invites (invited_by);
create index organization_invites_accepted_by_idx on public.organization_invites (accepted_by);
-- At most one open invite per (organization, email).
create unique index organization_invites_open_unique
  on public.organization_invites (organization_id, email)
  where accepted_at is null and revoked_at is null;

create trigger organization_invites_set_updated_at
  before update on public.organization_invites
  for each row execute function private.set_updated_at();

-- Platform admins ------------------------------------------------------------------------

create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  is_super_admin boolean not null default false,
  permissions text[] not null default '{}'
    check (
      permissions <@ array[
        'moderate_content',
        'manage_catalog',
        'manage_users',
        'manage_organizations',
        'view_billing',
        'manage_backgrounds',
        'manage_plans',
        'view_audit_log'
      ]::text[]
    ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.platform_admins is
  'Platform-level admins, separate from church roles. Managed with server credentials only.';

create trigger platform_admins_set_updated_at
  before update on public.platform_admins
  for each row execute function private.set_updated_at();

-- New user bootstrap: profile + personal organization + owner membership -----------------

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org_id uuid;
  v_name text;
  v_locale text;
begin
  v_name := left(
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'User'
    ),
    80
  );
  v_locale := case
    when new.raw_user_meta_data ->> 'locale' in ('am', 'en') then new.raw_user_meta_data ->> 'locale'
    else 'am'
  end;

  insert into public.profiles (id, display_name, preferred_locale)
  values (new.id, v_name, v_locale);

  insert into public.organizations (name, slug, type, default_locale, created_by)
  values (v_name, 'u-' || replace(new.id::text, '-', ''), 'personal', v_locale, new.id)
  returning id into v_org_id;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org_id, new.id, 'owner');

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Account deletion: remove the user's personal organization with them. Church orgs are kept.
create or replace function private.handle_user_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.organizations
  where type = 'personal' and created_by = old.id;
  return old;
end;
$$;

create trigger on_auth_user_deleted
  before delete on auth.users
  for each row execute function private.handle_user_deleted();

-- Used by the membership guard, which runs with the caller's privileges and so can't read
-- auth.users itself.
create or replace function private.auth_user_exists(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from auth.users u where u.id = uid);
$$;

revoke all on function private.auth_user_exists(uuid) from public;
grant execute on function private.auth_user_exists(uuid) to authenticated, service_role;

-- Membership guard (Spec §6 role-change rules) -------------------------------------------
--
-- Enforced for every write made directly through the Data API as `authenticated`:
--   * members are only added through trusted functions (accept_invite, org creation);
--   * only owner/admin can change roles or remove other members;
--   * nobody can raise their own role;
--   * admins cannot grant `owner` or modify/remove an owner;
--   * organization_id / user_id are immutable.
-- Enforced for everyone (including server credentials):
--   * the last owner of an organization cannot be demoted or removed, unless the
--     organization itself is being deleted (cascade).

create or replace function private.organization_members_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_actor_role public.org_role;
  v_org uuid := coalesce(new.organization_id, old.organization_id);
  v_other_owners integer;
  v_is_api_user boolean := current_user = 'authenticated';
begin
  if tg_op = 'UPDATE'
     and (new.organization_id <> old.organization_id or new.user_id <> old.user_id) then
    raise exception 'membership_immutable' using errcode = '42501';
  end if;

  if v_is_api_user then
    if tg_op = 'INSERT' then
      raise exception 'membership_insert_forbidden' using errcode = '42501';
    end if;

    select m.role into v_actor_role
    from public.organization_members m
    where m.organization_id = v_org and m.user_id = v_actor;

    if tg_op = 'UPDATE' then
      if new.role is distinct from old.role then
        if v_actor_role is null or v_actor_role not in ('owner', 'admin') then
          raise exception 'role_change_forbidden' using errcode = '42501';
        end if;
        if old.user_id = v_actor
           and private.org_role_rank(new.role) > private.org_role_rank(old.role) then
          raise exception 'self_promotion_forbidden' using errcode = '42501';
        end if;
        if v_actor_role = 'admin' and (new.role = 'owner' or old.role = 'owner') then
          raise exception 'owner_change_requires_owner' using errcode = '42501';
        end if;
      end if;
    elsif tg_op = 'DELETE' then
      if old.user_id <> v_actor then
        if v_actor_role is null or v_actor_role not in ('owner', 'admin') then
          raise exception 'member_remove_forbidden' using errcode = '42501';
        end if;
        if v_actor_role = 'admin' and old.role = 'owner' then
          raise exception 'owner_change_requires_owner' using errcode = '42501';
        end if;
      end if;
    end if;
  end if;

  -- Last-owner protection (applies to every role, including server credentials).
  if (tg_op = 'DELETE' and old.role = 'owner')
     or (tg_op = 'UPDATE' and old.role = 'owner' and new.role <> 'owner') then
    -- Cascading delete from organizations: the parent row is already gone.
    if not exists (select 1 from public.organizations o where o.id = old.organization_id) then
      return old;
    end if;
    -- Cascading delete from auth.users (account deletion): allow it.
    if tg_op = 'DELETE' and not private.auth_user_exists(old.user_id) then
      return old;
    end if;

    select count(*) into v_other_owners
    from public.organization_members m
    where m.organization_id = old.organization_id
      and m.role = 'owner'
      and m.id <> old.id;

    if v_other_owners = 0 then
      raise exception 'last_owner_protected' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger organization_members_guard
  before insert or update or delete on public.organization_members
  for each row execute function private.organization_members_guard();
