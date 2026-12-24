-- ============================================================
-- Phase 8 / 22: file space per company, and files in chat
-- STATUS: NOT YET APPLIED TO THE LIVE DATABASE
--
--   companies.plan              which plan the company is on. What a plan includes is in server/config/plans.js
--   companies.storage_limit_mb  a limit agreed with one company, instead of its plan's. Null for everyone else
--   messages.file_meta          type, size and preview of a message's file
--   public.company_storage()    how much space a company's files take. It adds up the stored files themselves,
--                               whose paths carry the company (kind/<company>/...), so it cannot drift
--
-- Existing rows: every company starts on FREE. No file or message changes.
-- Only the server may call the function; it reads storage.objects as its owner.
--
-- Apply before deploying the server that uses it.
--
-- Rollback:
--   drop function public.company_storage(uuid);
--   alter table public.messages drop column file_meta;
--   alter table public.companies drop column storage_limit_mb, drop column plan;
-- ============================================================
begin;

alter table public.companies
  add column plan text not null default 'FREE',
  add column storage_limit_mb integer,
  add constraint companies_storage_limit_mb_check check (storage_limit_mb >= 0);

alter table public.messages add column file_meta jsonb;

create function public.company_storage(p_company uuid)
returns table (used bigint, chat bigint, chat_30 bigint, chat_90 bigint, chat_180 bigint, total bigint)
language sql stable security definer set search_path = ''
as $$
  with files as (
    select coalesce((o.metadata ->> 'size')::bigint, 0) as size,
           o.created_at,
           o.bucket_id = 'worksphere-private' and split_part(o.name, '/', 2) = p_company::text as ours,
           split_part(o.name, '/', 1) = 'chat' as is_chat
    from storage.objects o
  )
  select coalesce(sum(size) filter (where ours), 0)::bigint,
         coalesce(sum(size) filter (where ours and is_chat), 0)::bigint,
         coalesce(sum(size) filter (where ours and is_chat and created_at < now() - interval '30 days'), 0)::bigint,
         coalesce(sum(size) filter (where ours and is_chat and created_at < now() - interval '90 days'), 0)::bigint,
         coalesce(sum(size) filter (where ours and is_chat and created_at < now() - interval '180 days'), 0)::bigint,
         coalesce(sum(size), 0)::bigint
  from files
$$;

revoke all on function public.company_storage(uuid) from public, anon, authenticated;
grant execute on function public.company_storage(uuid) to service_role;

commit;
