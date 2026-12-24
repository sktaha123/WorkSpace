-- ============================================================
-- Phase 8 / 21: edit, delete, hide and answer chat messages
-- STATUS: APPLIED 2026-12-24
--
-- Adds three optional columns to public.messages and one table. Existing rows keep null in all three.
--   messages.edited_at    when the sender last changed it
--   messages.deleted_at   when the sender deleted it for everyone; its text and file are gone by then
--   messages.reply_to     the message it answers
--   public.message_hides  messages a person deleted for themselves only
--
-- Who may edit or delete is decided by the server from public.chat_reads (docs/chat-plan.md).
-- message_hides.chat_id has no foreign key on purpose: the row already goes with its message, and a second path
-- between chats and messages would make the API's joined reads ambiguous.
--
-- Same model as every other table here: RLS on, anon and authenticated hold no table privileges,
-- trg_server_only as a second guard, the server uses service_role.
--
-- Apply before deploying the server that reads these columns.
--
-- Rollback:
--   drop table public.message_hides;
--   alter table public.messages drop column reply_to, drop column deleted_at, drop column edited_at;
-- ============================================================
begin;

alter table public.messages
  add column edited_at  timestamptz,
  add column deleted_at timestamptz,
  add column reply_to   uuid,
  add constraint messages_reply_to_fkey foreign key (reply_to) references public.messages (id) on delete set null;

create index idx_messages_reply_to on public.messages (reply_to) where reply_to is not null;

create table public.message_hides (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  chat_id    uuid not null,
  created_at timestamptz not null default now(),
  constraint message_hides_one_per_person unique (user_id, message_id)
);
create index idx_message_hides_message_id on public.message_hides (message_id);
create index idx_message_hides_user_chat on public.message_hides (user_id, chat_id);

alter table public.message_hides enable row level security;
revoke all on public.message_hides from public, anon, authenticated;
grant select, insert, update, delete on public.message_hides to service_role;

create trigger trg_server_only before insert or update or delete on public.message_hides
  for each row execute function private.reject_client_writes();

commit;
