-- ============================================================
-- Phase 17 / 37: the days a company is closed
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   public.holidays   one row for each closed day, with its name (docs/holidays.md)
--
-- Existing rows: unchanged. Apply before deploying the server that uses it.
--
-- Rollback:
--   drop table public.holidays;
-- ============================================================
begin;
set local lock_timeout = '5s';

create table public.holidays (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  day        date not null,
  name       text not null,
  created_at timestamptz not null default now(),
  constraint holidays_name_check check (name = btrim(name) and char_length(name) between 1 and 60),
  constraint holidays_one_per_day unique (company_id, day)
);

alter table public.holidays enable row level security;
revoke all on public.holidays from public, anon, authenticated;
grant select, insert, update, delete on public.holidays to service_role;

create trigger trg_server_only before insert or update or delete on public.holidays
  for each row execute function private.reject_client_writes();

commit;
