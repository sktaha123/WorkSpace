-- ============================================================
-- Phase 10 / 28: join by link
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   public.join_links      the one link a company shares, gone when it is turned off (docs/join-by-link.md)
--   public.join_requests   who asked to join with it, one row per person and company
--   public.accept_join_request   makes them an Employee, in one step with the request
--
-- Existing rows: unchanged.
--
-- Apply before deploying the server that uses it.
--
-- Rollback:
--   drop function public.accept_join_request(uuid, uuid, uuid);
--   drop table public.join_requests; drop table public.join_links;
-- ============================================================
begin;

create table public.join_links (
  company_id uuid primary key references public.companies(id) on delete cascade,
  token      text not null unique,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint join_links_token_check check (char_length(token) >= 20)
);
create index idx_join_links_created_by on public.join_links (created_by);

create table public.join_requests (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  status     text not null default 'PENDING',
  asked_at   timestamptz not null default now(),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  constraint join_requests_person_key unique (company_id, user_id),
  constraint join_requests_status_check check (status in ('PENDING', 'ACCEPTED', 'DECLINED')),
  constraint join_requests_decided_check check ((status = 'PENDING') = (decided_at is null))
);
create index idx_join_requests_user_id on public.join_requests (user_id);
create index idx_join_requests_decided_by on public.join_requests (decided_by);

alter table public.join_links enable row level security;
alter table public.join_requests enable row level security;
revoke all on public.join_links, public.join_requests from public, anon, authenticated;
grant select, insert, update, delete on public.join_links, public.join_requests to service_role;

create trigger trg_server_only before insert or update or delete on public.join_links
  for each row execute function private.reject_client_writes();
create trigger trg_server_only before insert or update or delete on public.join_requests
  for each row execute function private.reject_client_writes();

-- The server has checked that p_by is an Owner or Admin. Returns the person who joined, or null when someone else
-- has already decided. Somebody who became a member meanwhile keeps the role they have.
create function public.accept_join_request(p_request uuid, p_company uuid, p_by uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  update public.join_requests
     set status = 'ACCEPTED', decided_by = p_by, decided_at = now()
   where id = p_request and company_id = p_company and status = 'PENDING'
  returning user_id into v_user;
  if v_user is null then return null; end if;

  insert into public.company_members as m (company_id, user_id, role, status)
  values (p_company, v_user, 'EMPLOYEE', 'ACTIVE')
  on conflict (company_id, user_id) do update
    set role = 'EMPLOYEE', department_id = null, status = 'ACTIVE'
    where m.status is distinct from 'ACTIVE';
  return v_user;
end $$;
revoke execute on function public.accept_join_request(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.accept_join_request(uuid, uuid, uuid) to service_role;

commit;
