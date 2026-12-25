-- ============================================================
-- Phase 9 / 26: leave balance
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   public.leave_rules        one row per company once its Owner sets limits (docs/leave-balance.md).
--                             A type without a number has no limit
--   public.leave_allowances   a different number for one person
--
-- Existing rows: unchanged. What is used is always counted from public.leaves, never stored.
--
-- Apply before deploying the server that uses it.
--
-- Rollback:
--   drop table public.leave_allowances; drop table public.leave_rules;
-- ============================================================
begin;

create table public.leave_rules (
  company_id       uuid primary key references public.companies(id) on delete cascade,
  casual_days      smallint,
  sick_days        smallint,
  annual_days      smallint,
  maternity_days   smallint,
  year_start_month smallint not null default 1,
  saturday_off     boolean not null default false,
  updated_at       timestamptz not null default now(),
  constraint leave_rules_days_check check (
    casual_days between 0 and 366 and sick_days between 0 and 366
    and annual_days between 0 and 366 and maternity_days between 0 and 366
  ),
  constraint leave_rules_year_check check (year_start_month in (1, 4))
);

create table public.leave_allowances (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  leave_type text not null,
  days       smallint not null,
  updated_at timestamptz not null default now(),
  primary key (company_id, user_id, leave_type),
  constraint leave_allowances_type_check check (leave_type in ('CASUAL', 'SICK', 'ANNUAL', 'MATERNITY')),
  constraint leave_allowances_days_check check (days between 0 and 366)
);
create index idx_leave_allowances_user_id on public.leave_allowances (user_id);

alter table public.leave_rules enable row level security;
alter table public.leave_allowances enable row level security;
revoke all on public.leave_rules, public.leave_allowances from public, anon, authenticated;
grant select, insert, update, delete on public.leave_rules, public.leave_allowances to service_role;

create trigger trg_server_only before insert or update or delete on public.leave_rules
  for each row execute function private.reject_client_writes();
create trigger trg_server_only before insert or update or delete on public.leave_allowances
  for each row execute function private.reject_client_writes();
create trigger trg_set_updated_at before update on public.leave_rules
  for each row execute function private.set_updated_at();
create trigger trg_set_updated_at before update on public.leave_allowances
  for each row execute function private.set_updated_at();

commit;
