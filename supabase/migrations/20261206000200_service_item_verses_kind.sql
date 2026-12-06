-- ============================================================================================
-- Sermon verses (step 4): a service can show one of the church's verse lists between songs.
-- A new enum value has to be committed before anything uses it, so it has a migration of its
-- own; the column, checks and functions follow in the next migration.
-- ============================================================================================

alter type public.service_item_kind add value if not exists 'verses';
