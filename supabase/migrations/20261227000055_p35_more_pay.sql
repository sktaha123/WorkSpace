-- ============================================================
-- Phase 35 / 55: more ways to pay, and the daily count (docs/pay.md, docs/daily-count.md)
--
--   pay_items     what people are paid for by number: a shirt, a delivery, an hour
--   work_counts   who made or did how many of it on which day. Only what was checked counts for pay
--   pay_rules     more kinds: PIECE, OVER, TARGET (with item_id), OFFDAY, FULL, ALLOWANCE, ON_TIME, HAPPY.
--                 over_count: above or from how many. per: counted each DAY or each MONTH
--
-- STATUS: APPLIED to the live database on 2026-12-27
--
-- Adds only. Existing rules keep their meaning, and the server before this one keeps working with it as long as no
-- rule of a new kind was made.
--
-- Rollback:
--   delete from public.pay_rules where kind not in ('MONTH', 'DAY', 'PERCENT', 'TASK', 'GOAL');
--   alter table public.pay_rules drop constraint pay_rules_item, drop column item_id, drop column over_count, drop column per,
--     drop constraint pay_rules_kind, add constraint pay_rules_kind check (kind in ('MONTH', 'DAY', 'PERCENT', 'TASK', 'GOAL')),
--     drop constraint pay_rules_fit, and pay_rules_fit as in migration 54;
--   drop table public.work_counts, public.pay_items;
-- ============================================================
begin;
set local lock_timeout = '5s';

create table public.pay_items (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name       text not null constraint pay_items_name check (char_length(btrim(name)) between 1 and 60),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index pay_items_once on public.pay_items (company_id, lower(name));
create index idx_pay_items_created_by on public.pay_items (created_by);

create table public.work_counts (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  item_id    uuid not null references public.pay_items(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade, -- who made it
  day        date not null,
  qty        numeric(12,2) not null constraint work_counts_qty check (qty between 0 and 1000000), -- 0: checked, and none of it counts
  said       numeric(12,2) constraint work_counts_said check (said between 0 and 1000000), -- what they wrote, when the check changed it
  checked    boolean not null default false,
  checked_by uuid references public.profiles(id) on delete set null,
  added_by   uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index idx_work_counts_company_day on public.work_counts (company_id, day);
create index idx_work_counts_item on public.work_counts (item_id);
create index idx_work_counts_user on public.work_counts (user_id);
create index idx_work_counts_checked_by on public.work_counts (checked_by);
create index idx_work_counts_added_by on public.work_counts (added_by);

alter table public.pay_rules
  add column item_id uuid references public.pay_items(id) on delete cascade,
  add column over_count numeric(12,2) constraint pay_rules_over check (over_count > 0 and over_count <= 1000000),
  add column per text constraint pay_rules_per check (per in ('DAY', 'MONTH')),
  drop constraint pay_rules_kind,
  add constraint pay_rules_kind check (kind in
    ('MONTH', 'DAY', 'PERCENT', 'TASK', 'GOAL', 'PIECE', 'OVER', 'TARGET', 'OFFDAY', 'FULL', 'ALLOWANCE', 'ON_TIME', 'HAPPY')),
  drop constraint pay_rules_fit,
  add constraint pay_rules_fit check (case when kind = 'GOAL' then about = 'GOAL' when kind = 'TASK' then about <> 'GOAL' when kind = 'PERCENT' then true else about = 'ALL' end),
  add constraint pay_rules_item check (
    (kind in ('PIECE', 'OVER', 'TARGET')) = (item_id is not null)
    and (kind in ('OVER', 'TARGET', 'FULL')) = (over_count is not null)
    and (kind in ('OVER', 'TARGET', 'FULL', 'ALLOWANCE')) = (per is not null)
    and (kind <> 'ALLOWANCE' or task_word is not null));
create index idx_pay_rules_item on public.pay_rules (item_id);

do $$
declare t text;
begin
  foreach t in array array['pay_items', 'work_counts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('create trigger trg_server_only before insert or update or delete on public.%I for each row execute function private.reject_client_writes()', t);
  end loop;
end $$;

commit;
