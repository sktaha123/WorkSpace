-- ============================================================
-- Phase 21 / 41: groups in chat
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   chats.type = 'GROUP'   a chat that only the people in it can see (docs/chat-plan.md)
--   chat_members           who is in it, and since when. Someone who leaves the company leaves its groups too.
--
-- Adds only: existing rows stay as they are. Do not go back to a server from before this once groups exist: it takes
-- every chat that is not direct for one of the whole company.
--
-- Rollback:
--   delete from public.chats where type = 'GROUP';
--   drop trigger trg_leave_groups on public.company_members; drop function private.leave_groups();
--   drop table public.chat_members;
--   alter table public.chats drop constraint chats_group_name_check, drop constraint chats_type_check,
--     add constraint chats_type_check check (type in ('COMPANY', 'DIRECT'));
--   and private.can_access_chat from 20261205000002_p0_functions_policies.sql
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.chats
  drop constraint chats_type_check,
  add constraint chats_type_check check (type in ('COMPANY', 'DIRECT', 'GROUP')),
  add constraint chats_group_name_check check (type <> 'GROUP' or (name is not null and name = btrim(name) and char_length(name) between 1 and 60));

create table public.chat_members (
  chat_id  uuid not null references public.chats(id) on delete cascade,
  user_id  uuid not null references public.profiles(id) on delete cascade,
  added_by uuid references public.profiles(id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);
create index idx_chat_members_user on public.chat_members (user_id);
create index idx_chat_members_added_by on public.chat_members (added_by) where added_by is not null;

alter table public.chat_members enable row level security;
revoke all on public.chat_members from public, anon, authenticated;
grant select, insert, update, delete on public.chat_members to service_role;

create trigger trg_server_only before insert or update or delete on public.chat_members
  for each row execute function private.reject_client_writes();

create function private.leave_groups() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.status = 'ACTIVE' then return null; end if;
  delete from public.chat_members m using public.chats c
    where c.id = m.chat_id and c.company_id = old.company_id and m.user_id = old.user_id;
  return null;
end $$;
revoke execute on function private.leave_groups() from public, anon, authenticated;

create trigger trg_leave_groups after update of status or delete on public.company_members
  for each row when (old.status = 'ACTIVE') execute function private.leave_groups();

-- Not used by the app today, which reads through its server. Closed for groups all the same.
create or replace function private.can_access_chat(p_chat uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chats c
    where c.id = p_chat
      and private.is_company_member(c.company_id)
      and case c.type
        when 'COMPANY' then true
        when 'DIRECT' then (select auth.uid()) in (c.initiator_user_id, c.recipient_user_id)
        else exists (select 1 from public.chat_members m where m.chat_id = c.id and m.user_id = (select auth.uid()))
      end
  );
$$;

commit;
