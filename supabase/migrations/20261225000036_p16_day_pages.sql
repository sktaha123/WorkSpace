-- ============================================================
-- Phase 16 / 36: a customer's page about one day
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   public.day_pages   what was done for a customer on one day, as it was sent to them (docs/site-diary.md)
--                      work: [{ task, title, by, photos: [task_photos.id] }]
--
-- Existing rows: unchanged. Apply before deploying the server that uses it.
--
-- Rollback:
--   drop table public.day_pages;
-- ============================================================
begin;
set local lock_timeout = '5s';

create table public.day_pages (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete cascade,
  token         text not null unique,
  day           date not null,
  customer      text not null,
  message       text,
  work          jsonb not null, -- titles and names as they were that day
  task_ids      uuid[] not null, -- the same tasks, to look them up
  sent_by       uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null,
  turned_off_at timestamptz,
  opened_at     timestamptz,
  constraint day_pages_token_check check (char_length(token) >= 20),
  constraint day_pages_text_check check (char_length(customer) between 1 and 80 and char_length(coalesce(message, '')) <= 300),
  constraint day_pages_work_check check (jsonb_typeof(work) = 'array' and jsonb_array_length(work) between 1 and 100
    and cardinality(task_ids) = jsonb_array_length(work))
);
-- A customer has one working page for a day.
create unique index day_pages_one_per_day on public.day_pages (company_id, day, lower(customer)) where turned_off_at is null;
create index idx_day_pages_task_ids on public.day_pages using gin (task_ids);
create index idx_day_pages_sent_by on public.day_pages (sent_by);

alter table public.day_pages enable row level security;
revoke all on public.day_pages from public, anon, authenticated;
grant select, insert, update, delete on public.day_pages to service_role;

create trigger trg_server_only before insert or update or delete on public.day_pages
  for each row execute function private.reject_client_writes();

commit;
