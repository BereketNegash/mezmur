-- M0 foundation: internal schema, shared enums and trigger helpers.
--
-- `private` holds helper functions and internal tables. It is NOT exposed through the
-- Data API (only `public` and `graphql_public` are), but API roles need USAGE so that
-- RLS policies can call the helper functions.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- Shared enums -------------------------------------------------------------------------

create type public.org_type as enum ('church', 'personal');

create type public.org_role as enum (
  'owner',
  'admin',
  'worship_leader',
  'operator',
  'musician',
  'member'
);

-- Locales supported by the app. Keep in sync with i18n/routing.ts.
create domain public.app_locale as text check (value in ('am', 'en'));

-- Trigger helper: keep updated_at current --------------------------------------------

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Role ranking used by the membership guard (higher = more authority).
create or replace function private.org_role_rank(r public.org_role)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case r
    when 'owner' then 6
    when 'admin' then 5
    when 'worship_leader' then 4
    when 'operator' then 3
    when 'musician' then 2
    when 'member' then 1
  end;
$$;
