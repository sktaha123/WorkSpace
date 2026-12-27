-- ============================================================
-- Phase 31 / 51: who may do what in a company (docs/permissions.md)
--
--   companies.permissions   only what the Owner changed, as { "LEAVE_DECIDE": "ADMIN", ... }. The usual answers and the
--                           allowed ones are in server/config/permissions.js.
--
-- STATUS: APPLIED to the live database on 2026-12-27
--
-- Existing companies start with {}, which is how everything worked before.
-- The server before this one keeps working with it. Apply before deploying the server that uses it.
--
-- Rollback:
--   alter table public.companies drop column permissions;
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.companies add column permissions jsonb not null default '{}'::jsonb
  constraint companies_permissions_object check (jsonb_typeof(permissions) = 'object');
commit;
