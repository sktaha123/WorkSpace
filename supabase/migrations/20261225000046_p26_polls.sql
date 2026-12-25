-- ============================================================
-- Phase 26 / 46: polls in chat
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   messages.poll   { options: [text] } when the message asks everyone to choose. Its words are the question.
--   poll_votes      one choice for each person; `option` counts from 0 (docs/chat-plan.md)
--
-- Adds only: existing rows stay as they are, and the server from before keeps working (it shows the question).
--
-- Rollback:
--   drop table public.poll_votes;
--   alter table public.messages drop column poll;
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.messages
  add column poll jsonb constraint messages_poll_check check (poll is null or jsonb_array_length(poll -> 'options') between 2 and 10);

create table public.poll_votes (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  option     smallint not null check (option between 0 and 9),
  voted_at   timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index idx_poll_votes_user on public.poll_votes (user_id);

alter table public.poll_votes enable row level security;
revoke all on public.poll_votes from public, anon, authenticated;
grant select, insert, update, delete on public.poll_votes to service_role;

create trigger trg_server_only before insert or update or delete on public.poll_votes
  for each row execute function private.reject_client_writes();

commit;
