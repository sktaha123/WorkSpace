-- ============================================================
-- Phase 25 / 45: announcements
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   chats.type = 'ANNOUNCEMENT'   the company's news: everyone reads it; the Owner, admins and managers write
--                                 (docs/chat-plan.md). One for each company. New companies get theirs from the server.
--
-- Adds only: existing rows stay as they are, and the server from before keeps working (it shows such a chat to nobody).
--
-- Rollback:
--   delete from public.chats where type = 'ANNOUNCEMENT';
--   drop index public.chats_one_announcement;
--   alter table public.chats drop constraint chats_type_check,
--     add constraint chats_type_check check (type in ('COMPANY', 'DIRECT', 'GROUP', 'PROJECT'));
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.chats
  drop constraint chats_type_check,
  add constraint chats_type_check check (type in ('COMPANY', 'DIRECT', 'GROUP', 'PROJECT', 'ANNOUNCEMENT'));
create unique index chats_one_announcement on public.chats (company_id) where type = 'ANNOUNCEMENT';

insert into public.chats (company_id, type, name)
  select id, 'ANNOUNCEMENT', 'Announcements' from public.companies;

commit;
