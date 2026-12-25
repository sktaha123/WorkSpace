-- ============================================================
-- Phase 13 / 32: the evening summary
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   companies.day_summary_on  the day whose summary was last sent to the company's owners and admins, so none is
--                             sent twice. Null until the first one. (docs/day-summary.md)
--
-- Existing rows: unchanged. No new timer: the one of migration 30 keeps the server awake until 21:20 India time.
-- Apply before deploying the server that uses it.
--
-- Rollback:
--   alter table public.companies drop column day_summary_on;
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.companies add column day_summary_on date;

commit;
