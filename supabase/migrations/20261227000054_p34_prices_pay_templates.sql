-- ============================================================
-- Phase 34 / 54: prices, own steps, own details, pay, own templates
-- (docs/prices.md, docs/work-setup.md, docs/pay.md, docs/business-templates.md)
--
--   companies.currency      the sign in front of prices
--   companies.stages        the company's own steps of work, or null for the usual four
--   companies.task_fields   extra things to fill in on a task
--   services                the price list
--   task_sales              what is charged for a task. A table of its own, so that it is only sent to those who may see prices
--   tasks.stage, details    which of the own steps a task is at, and its extra details; task_repeats has items and details
--   key_results.source      also SALES: the prices of finished work. goal_numbers() adds them up
--   pay_rules               how someone is paid, from a day on. A change ends a rule and starts another
--   pay_extras              an advance, a deduction or an extra
--   pay_months              a month that was paid, kept as it was
--   setup_templates         an owner's own ready-made start, for any of their companies
--   companies.business      four more kinds
--
-- STATUS: APPLIED to the live database on 2026-12-27
--
-- Adds only. Existing rows keep their meaning, and the server before this one keeps working with it.
--
-- Rollback:
--   drop table public.setup_templates, public.pay_months, public.pay_extras, public.pay_rules, public.task_sales, public.services;
--   (first goal_numbers() as in migration 52)
--   alter table public.tasks drop column stage, drop column details;
--   alter table public.task_repeats drop column items, drop column details;
--   alter table public.companies drop column currency, drop column stages, drop column task_fields;
--   and the checks companies_business_known and key_results_source as in migration 52.
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.companies
  add column currency text not null default '₹' constraint companies_currency check (currency in ('₹', '$', '€', '£')),
  add column stages jsonb constraint companies_stages check (jsonb_typeof(stages) = 'array' and jsonb_array_length(stages) between 4 and 12),
  add column task_fields jsonb not null default '[]'::jsonb constraint companies_task_fields check (jsonb_typeof(task_fields) = 'array' and jsonb_array_length(task_fields) <= 10),
  drop constraint companies_business_known,
  add constraint companies_business_known check (business in
    ('SALON', 'REAL_ESTATE', 'REPAIR', 'SHOP', 'TEAM', 'OTHER', 'INTERIORS', 'RESTAURANT', 'FACTORY', 'AGENCY'));

create table public.services (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name       text not null constraint services_name check (char_length(btrim(name)) between 1 and 80),
  price      numeric(12,2) not null constraint services_price check (price between 0 and 1000000000),
  active     boolean not null default true, -- one that is no longer offered stays for the work that has it
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index services_once on public.services (company_id, lower(name));
create index idx_services_created_by on public.services (created_by);

create table public.task_sales (
  task_id    uuid primary key references public.tasks(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  items      jsonb not null constraint task_sales_items check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30), -- [{ service, name, price, qty }] as they were agreed
  total      numeric(14,2) not null constraint task_sales_total check (total between 0 and 100000000000),
  updated_at timestamptz not null default now()
);
create index idx_task_sales_company on public.task_sales (company_id);

alter table public.tasks
  add column stage text constraint tasks_stage check (char_length(stage) between 1 and 40),
  add column details jsonb not null default '{}'::jsonb constraint tasks_details check (jsonb_typeof(details) = 'object');
alter table public.task_repeats
  add column items jsonb not null default '[]'::jsonb constraint task_repeats_items check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 30),
  add column details jsonb not null default '{}'::jsonb constraint task_repeats_details check (jsonb_typeof(details) = 'object');

alter table public.key_results drop constraint key_results_source,
  add constraint key_results_source check (source in ('CHECKIN', 'ENTRIES', 'TASKS_DONE', 'SALES', 'ON_TIME', 'FIRST_TIME', 'HAPPY', 'COMPLAINTS', 'WORK'));

create table public.pay_rules (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete cascade,
  user_id       uuid references public.profiles(id) on delete cascade, -- null: everyone
  kind          text not null constraint pay_rules_kind check (kind in ('MONTH', 'DAY', 'PERCENT', 'TASK', 'GOAL')),
  amount        numeric(12,2) not null constraint pay_rules_amount check (amount > 0 and amount <= 1000000000 and (kind <> 'PERCENT' or amount <= 100)),
  about         text not null default 'ALL' constraint pay_rules_about check (about in ('ALL', 'SERVICE', 'GOAL')),
  service_id    uuid references public.services(id) on delete set null,
  key_result_id uuid references public.key_results(id) on delete set null,
  task_word     text constraint pay_rules_task_word check (char_length(btrim(task_word)) between 1 and 40),
  own_part      boolean not null default false, -- a goal: when their own part is reached, instead of the whole
  starts_on     date not null,
  ends_on       date,
  created_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint pay_rules_days check (ends_on is null or ends_on >= starts_on),
  constraint pay_rules_fit check (case kind when 'GOAL' then about = 'GOAL' when 'MONTH' then about = 'ALL' when 'DAY' then about = 'ALL' when 'TASK' then about <> 'GOAL' else true end)
);
create index idx_pay_rules_company on public.pay_rules (company_id, starts_on);
create index idx_pay_rules_user on public.pay_rules (user_id);
create index idx_pay_rules_service on public.pay_rules (service_id);
create index idx_pay_rules_key_result on public.pay_rules (key_result_id);
create index idx_pay_rules_created_by on public.pay_rules (created_by);

create table public.pay_extras (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  day        date not null,
  amount     numeric(12,2) not null constraint pay_extras_amount check (amount <> 0 and abs(amount) <= 1000000000), -- below 0: an advance or a deduction
  note       text not null constraint pay_extras_note check (char_length(btrim(note)) between 1 and 200),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index idx_pay_extras_company_day on public.pay_extras (company_id, day);
create index idx_pay_extras_user on public.pay_extras (user_id);
create index idx_pay_extras_created_by on public.pay_extras (created_by);

create table public.pay_months (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  month      date not null constraint pay_months_first check (extract(day from month) = 1),
  lines      jsonb not null constraint pay_months_lines check (jsonb_typeof(lines) = 'array'),
  total      numeric(14,2) not null,
  currency   text not null,
  paid_by    uuid references public.profiles(id) on delete set null,
  paid_at    timestamptz not null default now(),
  constraint pay_months_once unique (company_id, user_id, month)
);
create index idx_pay_months_user on public.pay_months (user_id);
create index idx_pay_months_paid_by on public.pay_months (paid_by);

create table public.setup_templates (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  name       text not null constraint setup_templates_name check (char_length(btrim(name)) between 1 and 80),
  content    jsonb not null constraint setup_templates_content check (jsonb_typeof(content) = 'object' and pg_column_size(content) < 200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index setup_templates_once on public.setup_templates (owner_id, lower(name));

do $$
declare t text;
begin
  foreach t in array array['services', 'task_sales', 'pay_rules', 'pay_extras', 'pay_months', 'setup_templates'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('create trigger trg_server_only before insert or update or delete on public.%I for each row execute function private.reject_client_writes()', t);
  end loop;
  foreach t in array array['services', 'task_sales', 'setup_templates'] loop
    execute format('create trigger trg_set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
  end loop;
end $$;

-- As in migration 52, with the prices of the finished work.
create or replace function public.goal_numbers(p_company uuid, p_from date, p_words text[])
returns jsonb
language sql
stable
set search_path = ''
as $$
  with done as (
    select t.title, t.assigned_to as person, coalesce(s.total, 0) as total, coalesce(t.rejection_count, 0) as sent_back,
           (coalesce(t.reviewed_at, t.updated_at) at time zone 'Asia/Kolkata')::date as day,
           (t.deadline at time zone 'UTC')::date as due,
           (coalesce(t.submitted_at, t.reviewed_at, t.updated_at) at time zone 'Asia/Kolkata')::date as sent
    from public.tasks t left join public.task_sales s on s.task_id = t.id
    where t.company_id = p_company and t.status = 'COMPLETED' and coalesce(t.reviewed_at, t.updated_at) >= p_from - 1
  ), answers as (
    select r.answer, t.assigned_to as person, (r.answered_at at time zone 'Asia/Kolkata')::date as day,
           row_number() over (partition by r.task_id order by r.answered_at desc) as newest
    from public.receipts r join public.tasks t on t.id = r.task_id
    where r.company_id = p_company and r.answered_at >= p_from - 1
  )
  select jsonb_build_object(
    'tasks', (select coalesce(jsonb_agg(x), '[]') from (
      select w.word, d.day, d.person, count(*) as done, count(d.due) as dated,
             count(*) filter (where d.sent <= d.due) as on_time, count(*) filter (where d.sent_back = 0) as first_time, sum(d.total) as sales
      from done d join unnest(p_words) as w(word) on w.word = '' or strpos(lower(d.title), lower(w.word)) > 0
      where d.day >= p_from group by 1, 2, 3) x),
    'answers', (select coalesce(jsonb_agg(x), '[]') from (
      select a.day, a.person, count(*) filter (where a.answer = 'GOOD' and a.newest = 1) as good,
             count(*) filter (where a.newest = 1) as answered, count(*) filter (where a.answer = 'WRONG') as wrong
      from answers a where a.day >= p_from group by 1, 2) x),
    'entries', (select coalesce(jsonb_agg(x), '[]') from (
      select e.key_result_id as kr, e.day, e.user_id as person, sum(e.amount) as amount
      from public.goal_entries e where e.company_id = p_company and e.day >= p_from group by 1, 2, 3) x),
    'checkins', (select coalesce(jsonb_agg(x), '[]') from (
      select distinct on (c.key_result_id, 2) c.key_result_id as kr, (c.created_at at time zone 'Asia/Kolkata')::date as day, c.value
      from public.okr_checkins c where c.company_id = p_company and c.created_at >= p_from - 1
      order by c.key_result_id, 2, c.created_at desc) x),
    'work', (select coalesce(jsonb_agg(x), '[]') from (
      select coalesce(t.objective_id, p.objective_id) as goal, count(*) as total, count(*) filter (where t.status = 'COMPLETED') as done
      from public.tasks t left join public.projects p on p.id = t.project_id
      where t.company_id = p_company and coalesce(t.objective_id, p.objective_id) is not null group by 1) x)
  )
$$;

commit;
