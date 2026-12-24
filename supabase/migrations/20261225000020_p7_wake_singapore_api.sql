-- ============================================================
-- Phase 7 / 20: wake the API in Singapore for the morning reminders
-- STATUS: APPLIED to the live database on 2026-12-24
--
-- The API moved from Oregon to Singapore. Scheduling under the same name replaces the timer of migration 18.
-- Rollback: run the select again with https://workspace-4cr6.onrender.com/api/health
-- ============================================================
select cron.schedule(
  'wake-api-for-reminders',
  '30,40 3 * * *',
  $$ select net.http_get(url := 'https://goalstrand-api-sg.onrender.com/api/health', timeout_milliseconds := 90000) $$
);
