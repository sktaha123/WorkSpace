-- ============================================================
-- Phase 10 / 27: "I'm stuck" on a task
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   tasks.stuck_reason   why the assignee cannot go on, null when they can (docs/staff-screen.md)
--   tasks.stuck_note     their own words, for OTHER
--   tasks.stuck_at       since when
--
-- Work sent for review, finished or given to someone else is no longer stuck. Many paths change those, so a
-- trigger clears it and none can forget.
--
-- Existing rows: unchanged, nothing is stuck.
--
-- Apply before deploying the server that uses it.
--
-- Rollback:
--   drop trigger trg_clear_stuck on public.tasks; drop function private.clear_stuck();
--   alter table public.tasks drop column stuck_reason, drop column stuck_note, drop column stuck_at;
-- ============================================================
begin;

alter table public.tasks
  add column stuck_reason text,
  add column stuck_note   text,
  add column stuck_at     timestamptz,
  add constraint tasks_stuck_check check (
    (stuck_reason is null and stuck_note is null and stuck_at is null)
    or (stuck_reason is not null and stuck_at is not null
      and stuck_reason in ('MATERIAL', 'CUSTOMER', 'HELP', 'TIME', 'OTHER')
      and (stuck_reason <> 'OTHER' or stuck_note is not null)
      and (stuck_note is null or char_length(stuck_note) between 1 and 200))
  );

create function private.clear_stuck() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.stuck_reason := null;
  new.stuck_note := null;
  new.stuck_at := null;
  return new;
end;
$$;
revoke all on function private.clear_stuck() from public;

create trigger trg_clear_stuck before update on public.tasks
  for each row
  when (new.stuck_reason is not null
    and (new.status in ('REVIEW', 'COMPLETED') or new.assigned_to is distinct from old.assigned_to))
  execute function private.clear_stuck();

commit;
