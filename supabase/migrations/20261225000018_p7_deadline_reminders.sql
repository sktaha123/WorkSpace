-- ============================================================
-- Phase 7 / 18: deadline reminders
-- STATUS: APPLIED to the live database on 2026-12-24 (recorded there as p7_deadline_reminders).
--
-- Adds one table and one daily timer. It changes no existing table, function, policy or row.
--   public.task_reminders   which reminder was sent, to whom and for which due day, so none is sent twice
--   cron job                opens the API's health page at 9:00 and 9:10 India time (03:30 and 03:40 UTC)
--
-- The free server sleeps when nobody uses the app. The timer only wakes it; the server decides what to send
-- (server/jobs/deadline-reminders.js). The request carries no key and no data.
--
-- Turns on two Supabase extensions: pg_cron (timers) and pg_net (web requests from the database).
--
-- Rollback:
--   select cron.unschedule('wake-api-for-reminders');
--   drop table public.task_reminders;
--   drop extension pg_net; drop extension pg_cron;   -- only when nothing else uses them
-- ============================================================
begin;

create table public.task_reminders (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.tasks(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null,
  due_on     date not null,
  created_at timestamptz not null default now(),
  constraint task_reminders_kind_check check (kind in ('DUE_TOMORROW', 'LATE')),
  constraint task_reminders_once unique (task_id, user_id, kind, due_on)
);
create index idx_task_reminders_user_id on public.task_reminders (user_id);

alter table public.task_reminders enable row level security;
revoke all on public.task_reminders from public, anon, authenticated;
grant select, insert, update, delete on public.task_reminders to service_role;

create trigger trg_server_only before insert or update or delete on public.task_reminders
  for each row execute function private.reject_client_writes();

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Twice, in case the first request is lost while the server starts. The second one sends nothing new.
select cron.schedule(
  'wake-api-for-reminders',
  '30,40 3 * * *',
  $$ select net.http_get(url := 'https://workspace-4cr6.onrender.com/api/health', timeout_milliseconds := 90000) $$
);

commit;
