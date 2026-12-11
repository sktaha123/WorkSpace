-- ============================================================
-- Phase 3 / 13: OKR cycles and objectives (stage P3-1, docs/phase-3-plan.md)
-- STATUS: APPLIED to the live project 2026-12-11 (recorded in Supabase history as p3_okr_cycles_objectives;
-- rehearsal passed first, 6 checks; supabase/ops/verify_after_13.sql all OK; live test 40/40).
--
-- Adds two EMPTY tables. It changes no existing table, function, policy or row.
--   public.okr_cycles  a dated period per company ("2027 Q1"); can be closed
--   public.objectives  company, department or individual objective inside one cycle,
--                      with an optional parent objective
-- Key results and check-ins arrive in migration 14 (P3-2).
--
-- Same model as every other table here:
--   * RLS on; anon and authenticated hold NO table privileges; the server uses service_role
--   * an inert SELECT policy through private.is_company_member (all members can read, decision D11)
--   * trg_server_only blocks writes from client roles as a second guard
--   * company_id on every row, foreign keys indexed, updated_at kept by private.set_updated_at()
--
-- Integrity that a CHECK cannot express is done in one BEFORE trigger, private.validate_objective():
--   * the cycle, department and parent belong to the SAME company as the objective
--   * the owner is an ACTIVE member of that company
--   * a parent must be at a strictly higher level (COMPANY above DEPARTMENT above INDIVIDUAL),
--     in the same cycle. Because rank must strictly decrease going up, a loop is impossible.
--   * company_id, cycle_id and level cannot be changed after creation
--
-- Deliberate choices:
--   * Foreign keys to cycles, departments and parent objectives use NO ACTION (not SET NULL):
--     deleting a cycle, department or parent that is still referenced is refused, so history is
--     never silently detached. Deleting a whole company still works, because everything goes
--     in the same statement.
--   * owner_id is SET NULL when a profile is deleted, so the objective survives. The server
--     requires an owner on create; the database does not force it, because of that SET NULL.
--   * "Closed cycles are read-only except for Owners" (D3) and the role rules (D11, D13) are
--     enforced by the server, which knows the caller's role. The database stores the state.
--
-- Rollback (both tables are empty when this is applied):
--   drop table public.objectives;
--   drop table public.okr_cycles;
--   drop function private.validate_objective();
-- ============================================================
begin;

create table public.okr_cycles (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name       text not null,
  start_date date not null,
  end_date   date not null,
  status     text not null default 'ACTIVE',
  closed_at  timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint okr_cycles_name_len   check (char_length(btrim(name)) between 1 and 100),
  constraint okr_cycles_dates      check (end_date > start_date),
  constraint okr_cycles_status     check (status in ('ACTIVE', 'CLOSED')),
  constraint okr_cycles_closed_at  check ((status = 'CLOSED') = (closed_at is not null)),
  constraint okr_cycles_name_unique unique (company_id, name)
);

create table public.objectives (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies(id) on delete cascade,
  cycle_id        uuid not null references public.okr_cycles(id),
  level           text not null,
  department_id   uuid references public.departments(id),
  owner_id        uuid references public.profiles(id) on delete set null,
  parent_id       uuid references public.objectives(id),
  title           text not null,
  description     text,
  status          text not null default 'DRAFT',
  health_override text,
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint objectives_title_len   check (char_length(btrim(title)) between 1 and 200),
  constraint objectives_desc_len    check (description is null or char_length(description) <= 2000),
  constraint objectives_level       check (level in ('COMPANY', 'DEPARTMENT', 'INDIVIDUAL')),
  constraint objectives_status      check (status in ('DRAFT', 'ACTIVE', 'ARCHIVED')),
  constraint objectives_health      check (health_override is null or health_override in ('ON_TRACK', 'AT_RISK', 'OFF_TRACK')),
  constraint objectives_not_own_parent check (parent_id is null or parent_id <> id),
  constraint objectives_level_department check (
       (level = 'COMPANY'    and department_id is null)
    or (level = 'DEPARTMENT' and department_id is not null)
    or  level = 'INDIVIDUAL')
);

-- Indexes: every foreign key, plus the listing paths the API will use.
create index idx_okr_cycles_company_status    on public.okr_cycles (company_id, status);
create index idx_okr_cycles_created_by        on public.okr_cycles (created_by) where created_by is not null;
create index idx_objectives_company_cycle     on public.objectives (company_id, cycle_id);
create index idx_objectives_cycle_id          on public.objectives (cycle_id);
create index idx_objectives_department_id     on public.objectives (department_id) where department_id is not null;
create index idx_objectives_owner_id          on public.objectives (owner_id) where owner_id is not null;
create index idx_objectives_parent_id         on public.objectives (parent_id) where parent_id is not null;
create index idx_objectives_created_by        on public.objectives (created_by) where created_by is not null;

-- Cross-row integrity (see header). SECURITY DEFINER so it can read the referenced tables;
-- empty search_path; not callable by clients.
create or replace function private.validate_objective()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cycle_company uuid;
  v_cycle_id      uuid;
  v_dept_company  uuid;
  v_parent        record;
  v_rank_self     int;
  v_rank_parent   int;
begin
  if tg_op = 'UPDATE' then
    if new.company_id is distinct from old.company_id then
      raise exception 'objective company cannot be changed' using errcode = '23514';
    end if;
    if new.cycle_id is distinct from old.cycle_id then
      raise exception 'objective cycle cannot be changed' using errcode = '23514';
    end if;
    if new.level is distinct from old.level then
      raise exception 'objective level cannot be changed' using errcode = '23514';
    end if;
  end if;

  select company_id into v_cycle_company from public.okr_cycles where id = new.cycle_id;
  if v_cycle_company is distinct from new.company_id then
    raise exception 'cycle belongs to another company' using errcode = '23514';
  end if;

  if new.department_id is not null then
    select company_id into v_dept_company from public.departments where id = new.department_id;
    if v_dept_company is distinct from new.company_id then
      raise exception 'department belongs to another company' using errcode = '23514';
    end if;
  end if;

  if new.owner_id is not null and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id) then
    if not exists (select 1 from public.company_members m
                   where m.company_id = new.company_id and m.user_id = new.owner_id and m.status = 'ACTIVE') then
      raise exception 'owner is not an active member of the company' using errcode = '23514';
    end if;
  end if;

  if new.parent_id is not null then
    select company_id, cycle_id, level into v_parent from public.objectives where id = new.parent_id;
    if not found then
      raise exception 'parent objective not found' using errcode = '23503';
    end if;
    if v_parent.company_id is distinct from new.company_id then
      raise exception 'parent belongs to another company' using errcode = '23514';
    end if;
    if v_parent.cycle_id is distinct from new.cycle_id then
      raise exception 'parent is in a different cycle' using errcode = '23514';
    end if;
    v_rank_self   := case new.level when 'COMPANY' then 1 when 'DEPARTMENT' then 2 else 3 end;
    v_rank_parent := case v_parent.level when 'COMPANY' then 1 when 'DEPARTMENT' then 2 else 3 end;
    if v_rank_parent >= v_rank_self then
      raise exception 'parent must be at a higher level than the objective' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.validate_objective() from public, anon, authenticated;

create trigger trg_validate_objective before insert or update on public.objectives
  for each row execute function private.validate_objective();

create trigger trg_set_updated_at before update on public.okr_cycles
  for each row execute function private.set_updated_at();
create trigger trg_set_updated_at before update on public.objectives
  for each row execute function private.set_updated_at();

alter table public.okr_cycles enable row level security;
alter table public.objectives enable row level security;

revoke all on public.okr_cycles from anon, authenticated;
revoke all on public.objectives from anon, authenticated;
grant  all on public.okr_cycles to service_role;
grant  all on public.objectives to service_role;

create policy p3_okr_cycles_select on public.okr_cycles
  for select to authenticated using (private.is_company_member(company_id));
create policy p3_objectives_select on public.objectives
  for select to authenticated using (private.is_company_member(company_id));

create trigger trg_server_only before insert or update or delete on public.okr_cycles
  for each row execute function private.reject_client_writes();
create trigger trg_server_only before insert or update or delete on public.objectives
  for each row execute function private.reject_client_writes();

commit;
