-- M0 row-level security for identity and tenancy (Spec §6).
--
-- Default deny: RLS is enabled on every table, and privileges are granted explicitly.
-- `anon` has no privileges on any of these tables.

-- Helper functions (security definer, fixed search_path) --------------------------------

create or replace function private.is_org_member(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = org
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.has_org_role(org uuid, roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = org
      and m.user_id = (select auth.uid())
      and m.role = any (roles)
  );
$$;

-- `permission` null means "any platform admin".
create or replace function private.is_platform_admin(permission text default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins a
    where a.user_id = (select auth.uid())
      and (a.is_super_admin or permission is null or permission = any (a.permissions))
  );
$$;

create or replace function private.shares_org_with(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members mine
    join public.organization_members theirs
      on theirs.organization_id = mine.organization_id
    where mine.user_id = (select auth.uid())
      and theirs.user_id = other
  );
$$;

revoke all on function private.is_org_member(uuid) from public;
revoke all on function private.has_org_role(uuid, public.org_role[]) from public;
revoke all on function private.is_platform_admin(text) from public;
revoke all on function private.shares_org_with(uuid) from public;
revoke all on function private.handle_new_user() from public;
revoke all on function private.handle_user_deleted() from public;
grant execute on function private.is_org_member(uuid) to anon, authenticated, service_role;
grant execute on function private.has_org_role(uuid, public.org_role[]) to anon, authenticated, service_role;
grant execute on function private.is_platform_admin(text) to anon, authenticated, service_role;
grant execute on function private.shares_org_with(uuid) to anon, authenticated, service_role;

-- Explicit privileges ----------------------------------------------------------------------

revoke all on table
  public.profiles,
  public.organizations,
  public.organization_members,
  public.organization_invites,
  public.platform_admins
from anon, authenticated;

grant all on table
  public.profiles,
  public.organizations,
  public.organization_members,
  public.organization_invites,
  public.platform_admins
to service_role;

grant select on table public.profiles to authenticated;
grant update (display_name, avatar_path, preferred_locale) on table public.profiles to authenticated;

grant select on table public.organizations to authenticated;
grant update (name, logo_path, country, city, default_locale, description)
  on table public.organizations to authenticated;

grant select, delete on table public.organization_members to authenticated;
grant update (role) on table public.organization_members to authenticated;

grant select, insert, delete on table public.organization_invites to authenticated;
grant update (revoked_at) on table public.organization_invites to authenticated;

grant select on table public.platform_admins to authenticated;

-- Enable RLS -------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.organization_invites enable row level security;
alter table public.platform_admins enable row level security;

-- profiles ---------------------------------------------------------------------------------

create policy "profiles: read self and co-members"
  on public.profiles for select
  to authenticated
  using (
    id = (select auth.uid())
    or private.shares_org_with(id)
    or private.is_platform_admin('manage_users')
  );

create policy "profiles: update self"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- organizations ----------------------------------------------------------------------------

create policy "organizations: members read"
  on public.organizations for select
  to authenticated
  using (
    (deleted_at is null and private.is_org_member(id))
    or private.is_platform_admin('manage_organizations')
  );

create policy "organizations: owner/admin update"
  on public.organizations for update
  to authenticated
  using (deleted_at is null and private.has_org_role(id, array['owner', 'admin']::public.org_role[]))
  with check (private.has_org_role(id, array['owner', 'admin']::public.org_role[]));

-- organization_members ---------------------------------------------------------------------

create policy "members: co-members read"
  on public.organization_members for select
  to authenticated
  using (
    private.is_org_member(organization_id)
    or private.is_platform_admin('manage_organizations')
  );

create policy "members: owner/admin change roles"
  on public.organization_members for update
  to authenticated
  using (private.has_org_role(organization_id, array['owner', 'admin']::public.org_role[]))
  with check (private.has_org_role(organization_id, array['owner', 'admin']::public.org_role[]));

create policy "members: owner/admin remove, anyone can leave"
  on public.organization_members for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_org_role(organization_id, array['owner', 'admin']::public.org_role[])
  );

-- No insert policy: memberships are created by trusted functions only.

-- organization_invites ---------------------------------------------------------------------

create policy "invites: owner/admin read"
  on public.organization_invites for select
  to authenticated
  using (private.has_org_role(organization_id, array['owner', 'admin']::public.org_role[]));

create policy "invites: owner/admin create for church orgs"
  on public.organization_invites for insert
  to authenticated
  with check (
    private.has_org_role(organization_id, array['owner', 'admin']::public.org_role[])
    and invited_by = (select auth.uid())
    and accepted_at is null
    and accepted_by is null
    and revoked_at is null
    and exists (
      select 1 from public.organizations o
      where o.id = organization_id and o.type = 'church' and o.deleted_at is null
    )
  );

create policy "invites: owner/admin revoke"
  on public.organization_invites for update
  to authenticated
  using (private.has_org_role(organization_id, array['owner', 'admin']::public.org_role[]))
  with check (private.has_org_role(organization_id, array['owner', 'admin']::public.org_role[]));

create policy "invites: owner/admin delete"
  on public.organization_invites for delete
  to authenticated
  using (private.has_org_role(organization_id, array['owner', 'admin']::public.org_role[]));

-- platform_admins --------------------------------------------------------------------------

create policy "platform_admins: read own row; user managers read all"
  on public.platform_admins for select
  to authenticated
  using (user_id = (select auth.uid()) or private.is_platform_admin('manage_users'));

-- No write policies: platform admins are managed with server credentials only.
