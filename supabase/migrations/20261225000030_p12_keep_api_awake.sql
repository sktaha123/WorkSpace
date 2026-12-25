-- ============================================================
-- Phase 12 / 30: keep the API awake during working hours
-- STATUS: APPLIED to the live database on 2026-12-25
--
-- The free server sleeps after 15 quiet minutes and then needs half a minute to wake up, also for a customer who opens
-- a page. A small request every 10 minutes from 7:30 to 21:20 India time (UTC + 5:30) keeps it awake. That is about
-- 430 of the 750 free hours a month, which all free services of the Render workspace share. Remove it when the server
-- moves to a paid plan, which never sleeps.
--
-- Rollback: select cron.unschedule('keep-api-awake');
-- ============================================================
select cron.schedule(
  'keep-api-awake',
  '*/10 2-15 * * *',
  $$ select net.http_get(url := 'https://goalstrand-api-sg.onrender.com/api/health', timeout_milliseconds := 90000) $$
);
