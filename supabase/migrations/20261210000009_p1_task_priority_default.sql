-- ============================================================
-- Phase 1 / 09: tasks.priority default matches its CHECK constraint
-- STATUS: PROPOSED. Not applied. Follow-up to migration 08 (P1-2).
--
-- Found by the live test right after 08 was applied: tasks.priority defaulted to
-- 'MEDIUM' (uppercase) but tasks store priority in lowercase, and 08 added
-- tasks_priority_check for ('critical','high','medium','low'). Any insert that
-- leaves priority out would therefore fail. The application always sends a
-- priority (createTask), so no user-facing path was affected, but the default
-- must agree with the constraint. All other defaults were checked against their
-- constraints and are fine.
--
-- Only the column default changes. No existing row is touched.
--
-- Rollback:
--   alter table public.tasks alter column priority set default 'MEDIUM'::text;
-- (which would again conflict with tasks_priority_check)
-- ============================================================
begin;

alter table public.tasks alter column priority set default 'medium';

commit;
