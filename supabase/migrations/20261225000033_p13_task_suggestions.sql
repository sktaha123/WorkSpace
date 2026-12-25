-- ============================================================
-- Phase 13 / 33: suggest a task
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   public.task_suggestions  what an employee thinks needs doing. It becomes a task only when someone who may give
--                            out tasks accepts it (docs/suggest-a-task.md)
--
-- Existing rows: unchanged. Apply before deploying the server that uses it.
--
-- Rollback:
--   drop table public.task_suggestions;
-- ============================================================
begin;

create table public.task_suggestions (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  title      text not null,
  customer   text,
  note       text,
  photo      jsonb, -- { path, taken_at, time_known, in_app }. It moves to task_photos when accepted.
  status     text not null default 'PENDING',
  answer     text, -- why not
  task_id    uuid references public.tasks(id) on delete set null,
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  constraint task_suggestions_status_check check (status in ('PENDING', 'ACCEPTED', 'DECLINED')),
  constraint task_suggestions_decided_check check ((status = 'PENDING') = (decided_at is null)),
  constraint task_suggestions_text_check check (char_length(title) between 1 and 120 and char_length(coalesce(customer, '')) <= 80
    and char_length(coalesce(note, '')) <= 500 and char_length(coalesce(answer, '')) <= 200)
);
create index idx_task_suggestions_company_id on public.task_suggestions (company_id, status);
create index idx_task_suggestions_created_by on public.task_suggestions (created_by);
create index idx_task_suggestions_task_id on public.task_suggestions (task_id);
create index idx_task_suggestions_decided_by on public.task_suggestions (decided_by);

alter table public.task_suggestions enable row level security;
revoke all on public.task_suggestions from public, anon, authenticated;
grant select, insert, update, delete on public.task_suggestions to service_role;

create trigger trg_server_only before insert or update or delete on public.task_suggestions
  for each row execute function private.reject_client_writes();

commit;
