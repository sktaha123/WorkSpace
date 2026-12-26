-- ============================================================
-- Phase 30 / 50: who a notification is from (docs/design-system.md, Notifications)
--
--   notifications.actor_id   the person who did it, or null: a reminder, a summary, a customer without an account
--
-- STATUS: APPLIED to the live database on 2026-12-26
--
-- Existing rows: filled in only where the data proves who it was. Nothing else about them changes.
-- The server before this one keeps working with it. Apply before deploying the server that uses it.
--
-- Rollback:
--   alter table public.notifications drop column actor_id;
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.notifications add column actor_id uuid references public.profiles(id) on delete set null;
create index idx_notifications_actor on public.notifications (actor_id) where actor_id is not null;

-- Follows name the person, invitations their sender.
update public.notifications n set actor_id = p.id from public.profiles p
  where n.entity_type = 'USER' and n.related_entity_id = p.id;
update public.notifications n set actor_id = p.id from public.invitations i join public.profiles p on p.id = i.sender_id
  where n.entity_type = 'INVITATION' and n.related_entity_id = i.id;
-- A task given within a minute of being made was given by whoever made it.
update public.notifications n set actor_id = p.id from public.tasks t join public.profiles p on p.id = t.created_by
  where n.type = 'TASK_ASSIGNED' and n.related_entity_id = t.id and t.created_by is distinct from n.user_id
    and n.created_at between t.created_at - interval '1 minute' and t.created_at + interval '1 minute';
-- Work that was sent names its sender, who has the task.
update public.notifications n set actor_id = p.id from public.tasks t join public.profiles p on p.id = t.assigned_to
  where n.actor_id is null and n.type in ('TASK_REVIEW', 'TASK_STUCK') and n.related_entity_id = t.id and p.id is distinct from n.user_id
    and length(p.name) > 1 and (starts_with(n.message, p.name) or starts_with(n.title, p.name));
commit;
