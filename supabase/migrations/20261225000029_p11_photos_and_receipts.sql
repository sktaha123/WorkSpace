-- ============================================================
-- Phase 11 / 29: photos of the work, and the receipt a customer gets
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   public.task_photos   photos of a task, before and after, with the time they were taken (docs/work-photos.md)
--   public.receipts      the page a customer opens, and what they answered (docs/work-receipts.md)
--
-- Existing rows: unchanged. The one photo of older tasks stays in tasks.verification_image_url.
--
-- Apply before deploying the server that uses it.
--
-- Rollback:
--   drop table public.receipts; drop table public.task_photos;
-- ============================================================
begin;

create table public.task_photos (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id) on delete cascade,
  task_id     uuid not null references public.tasks(id) on delete cascade,
  kind        text not null default 'AFTER',
  path        text not null unique,
  taken_at    timestamptz not null,
  time_known  boolean not null default false, -- true: our server's clock, false: only the phone says so
  in_app      boolean not null default false, -- true: taken with the camera in the app
  taken_by    uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint task_photos_kind_check check (kind in ('BEFORE', 'AFTER'))
);
create index idx_task_photos_task_id on public.task_photos (task_id);
create index idx_task_photos_company_id on public.task_photos (company_id);
create index idx_task_photos_taken_by on public.task_photos (taken_by);

create table public.receipts (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete cascade,
  task_id       uuid not null references public.tasks(id) on delete cascade,
  token         text not null unique,
  customer      text not null,
  title         text not null,
  message       text,
  photo_ids     uuid[] not null default '{}',
  done_by       text, -- names as they were that day
  checked_by    text,
  sent_by       uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null,
  turned_off_at timestamptz,
  opened_at     timestamptz,
  answer        text,
  answer_note   text,
  answered_at   timestamptz,
  settled_at    timestamptz, -- someone dealt with "Something is wrong"
  settled_by    uuid references public.profiles(id) on delete set null,
  constraint receipts_token_check check (char_length(token) >= 20),
  constraint receipts_text_check check (char_length(customer) between 1 and 80 and char_length(title) between 1 and 120
    and char_length(coalesce(message, '')) <= 300 and char_length(coalesce(answer_note, '')) <= 500),
  constraint receipts_answer_check check (answer in ('GOOD', 'WRONG') and answered_at is not null or answer is null and answered_at is null)
);
create index idx_receipts_company_id on public.receipts (company_id, answered_at);
create index idx_receipts_sent_by on public.receipts (sent_by);
create index idx_receipts_settled_by on public.receipts (settled_by);
-- A task has one working page at a time.
create unique index receipts_one_per_task on public.receipts (task_id) where turned_off_at is null;

alter table public.task_photos enable row level security;
alter table public.receipts enable row level security;
revoke all on public.task_photos, public.receipts from public, anon, authenticated;
grant select, insert, update, delete on public.task_photos, public.receipts to service_role;

create trigger trg_server_only before insert or update or delete on public.task_photos
  for each row execute function private.reject_client_writes();
create trigger trg_server_only before insert or update or delete on public.receipts
  for each row execute function private.reject_client_writes();

commit;
