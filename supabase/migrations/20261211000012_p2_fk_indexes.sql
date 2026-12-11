-- ============================================================
-- Phase 2 / 12: indexes for foreign keys on cascade and lookup paths (P2-4, decision D6)
-- STATUS: PROPOSED. Not applied.
--
-- Why: when a company or user is deleted, Postgres must find the child rows by the
-- foreign key column. Without an index that is a scan of the whole child table. Several
-- of these columns are also filtered by the API (company_id, user_id, recipient_user_id,
-- initiator/recipient on chats).
--
-- What: 10 plain btree indexes on 8 tables. Nothing is dropped, no row or constraint changes.
--
-- Deliberately NOT included (the plan listed them; the evidence says they are redundant):
--   tasks (project_id, company_id)  and  subtasks (task_id, company_id)
--   The composite foreign keys are served by the existing idx_tasks_project_id and
--   idx_subtasks_task_id, because the check looks rows up by that leading column.
--   The advisor still lists them as "unindexed"; that is a false positive in effect.
-- Also not included: columns only touched when a user is deleted (messages.sender_id,
--   companies.owner_id, etc.). Tiny tables, rare operation; add later if a table grows.
--
-- Locking: CREATE INDEX (not CONCURRENTLY, which cannot run in a transaction) blocks writes
-- to that table while it builds. With these row counts that is milliseconds.
--
-- Rollback (safe, no data involved):
--   drop index if exists public.idx_leaves_company_id, public.idx_leaves_user_id,
--     public.idx_invitations_company_id, public.idx_invitations_recipient_user_id,
--     public.idx_departments_company_id, public.idx_notifications_company_id,
--     public.idx_activity_logs_company_id, public.idx_activity_logs_user_id,
--     public.idx_chats_initiator_recipient, public.idx_chats_recipient_user_id;
-- ============================================================
begin;

create index if not exists idx_leaves_company_id            on public.leaves (company_id);
create index if not exists idx_leaves_user_id               on public.leaves (user_id);
create index if not exists idx_invitations_company_id       on public.invitations (company_id);
create index if not exists idx_invitations_recipient_user_id on public.invitations (recipient_user_id);
create index if not exists idx_departments_company_id       on public.departments (company_id);
create index if not exists idx_notifications_company_id     on public.notifications (company_id);
create index if not exists idx_activity_logs_company_id     on public.activity_logs (company_id);
create index if not exists idx_activity_logs_user_id        on public.activity_logs (user_id);
-- chats: the pair lookup filters initiator and recipient together; the composite also covers
-- the initiator foreign key (leading column). The recipient foreign key needs its own.
create index if not exists idx_chats_initiator_recipient    on public.chats (initiator_user_id, recipient_user_id);
create index if not exists idx_chats_recipient_user_id      on public.chats (recipient_user_id);

commit;
