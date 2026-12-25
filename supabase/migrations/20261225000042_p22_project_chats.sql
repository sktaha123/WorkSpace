-- ============================================================
-- Phase 22 / 42: a chat for each project
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   chats.type = 'PROJECT'   the chat of a project, made the first time someone opens it (docs/chat-plan.md)
--   chats.project_id         that project. The chat goes with it.
--
-- The database keeps its people (chat_members) the same as those of the project (project_members), and its name.
--
-- Adds only: existing rows stay as they are, and the server from before keeps working (it treats such a chat as closed
-- to everyone it should be closed to).
--
-- Rollback:
--   delete from public.chats where type = 'PROJECT';
--   drop trigger trg_project_chat_people on public.project_members; drop function private.project_chat_people();
--   drop trigger trg_project_chat_back on public.company_members; drop function private.project_chat_back();
--   drop trigger trg_project_chat_name on public.projects; drop function private.project_chat_name();
--   alter table public.chats drop constraint chats_project_check, drop constraint chats_project_company_fkey,
--     drop column project_id, drop constraint chats_type_check,
--     add constraint chats_type_check check (type in ('COMPANY', 'DIRECT', 'GROUP'));
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.chats
  add column project_id uuid,
  add constraint chats_project_company_fkey foreign key (project_id, company_id)
    references public.projects (id, company_id) on delete cascade,
  drop constraint chats_type_check,
  add constraint chats_type_check check (type in ('COMPANY', 'DIRECT', 'GROUP', 'PROJECT')),
  add constraint chats_project_check check ((type = 'PROJECT') = (project_id is not null));
create unique index chats_one_per_project on public.chats (project_id) where project_id is not null;

create function private.project_chat_people() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.chat_members m using public.chats c
      where c.project_id = old.project_id and m.chat_id = c.id and m.user_id = old.user_id;
  else
    insert into public.chat_members (chat_id, user_id)
      select c.id, new.user_id from public.chats c
      join public.company_members cm on cm.company_id = c.company_id and cm.user_id = new.user_id and cm.status = 'ACTIVE'
      where c.project_id = new.project_id
      on conflict do nothing;
  end if;
  return null;
end $$;
create trigger trg_project_chat_people after insert or delete on public.project_members
  for each row execute function private.project_chat_people();

-- Someone who comes back to the company is still on its projects.
create function private.project_chat_back() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.chat_members (chat_id, user_id)
    select c.id, new.user_id from public.chats c
    join public.project_members pm on pm.project_id = c.project_id and pm.user_id = new.user_id
    where c.company_id = new.company_id
    on conflict do nothing;
  return null;
end $$;
create trigger trg_project_chat_back after update of status on public.company_members
  for each row when (new.status = 'ACTIVE' and old.status is distinct from 'ACTIVE') execute function private.project_chat_back();

create function private.project_chat_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.chats set name = new.name where project_id = new.id;
  return null;
end $$;
create trigger trg_project_chat_name after update of name on public.projects
  for each row when (new.name is distinct from old.name) execute function private.project_chat_name();

revoke execute on function private.project_chat_people(), private.project_chat_back(), private.project_chat_name() from public, anon, authenticated;

commit;
