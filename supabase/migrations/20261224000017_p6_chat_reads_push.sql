-- ============================================================
-- Phase 6 / 17: unread chat counts and phone alerts
-- STATUS: APPLIED to the live database on 2026-12-24 (recorded there as p6_chat_reads_push).
--
-- Adds two tables. It changes no existing table, function, policy or row.
--   public.chat_reads          when each person last read each conversation
--   public.push_subscriptions  the devices a person switched phone alerts on for
--
-- The app works without it: until it is applied there are no saved unread counts, and the switch for
-- phone alerts stays hidden.
--
-- Same model as every other table here: RLS on, anon and authenticated hold no table privileges,
-- trg_server_only as a second guard, the server uses service_role.
--
-- Effect on data: one chat_reads row per active member and conversation, dated now, so that old messages do
-- not all show up as unread on the first day.
--
-- Rollback:
--   drop table public.push_subscriptions;
--   drop table public.chat_reads;
--   drop index public.idx_messages_chat_created;
-- ============================================================
begin;

create table public.chat_reads (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  chat_id      uuid not null references public.chats(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  constraint chat_reads_one_per_person unique (user_id, chat_id)
);
create index idx_chat_reads_chat_id on public.chat_reads (chat_id);

create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now(),
  constraint push_subscriptions_https check (endpoint like 'https://%' and char_length(endpoint) <= 1000)
);
create index idx_push_subscriptions_user_id on public.push_subscriptions (user_id);

-- Unread counts read the newest messages of each conversation.
create index if not exists idx_messages_chat_created on public.messages (chat_id, created_at desc);

alter table public.chat_reads enable row level security;
alter table public.push_subscriptions enable row level security;

revoke all on public.chat_reads, public.push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.chat_reads, public.push_subscriptions to service_role;

create trigger trg_server_only before insert or update or delete on public.chat_reads
  for each row execute function private.reject_client_writes();
create trigger trg_server_only before insert or update or delete on public.push_subscriptions
  for each row execute function private.reject_client_writes();

insert into public.chat_reads (user_id, chat_id)
select distinct cm.user_id, c.id
from public.chats c
join public.company_members cm on cm.company_id = c.company_id and cm.status = 'ACTIVE'
join public.profiles p on p.id = cm.user_id
where c.type is distinct from 'DIRECT' or cm.user_id in (c.initiator_user_id, c.recipient_user_id)
on conflict (user_id, chat_id) do nothing;

commit;
