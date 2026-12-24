-- ============================================================
-- Phase 9 / 24: weekly summary
-- STATUS: APPLIED to the live database on 2026-12-24
--
--   companies.weekly_summary_on  the Monday whose summary was last sent to the company's managers, so none is sent
--                                twice. Null until the first one.
--
-- Existing rows: unchanged. No new timer: the one of migration 20 already wakes the server every morning.
--
-- Apply before deploying the server that uses it.
--
-- Rollback:
--   alter table public.companies drop column weekly_summary_on;
-- ============================================================
begin;

alter table public.companies add column weekly_summary_on date;

commit;
