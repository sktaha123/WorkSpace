-- ============================================================
-- Phase 29 / 49: hear about screens that crash (docs/crash-reports.md)
--
--   public.app_errors    one row per problem, counted. No person, no company, no text anyone wrote.
--   report_app_error()   adds or counts one, and says whether to tell the people who run Goalstrand now
--
-- STATUS: APPLIED to the live database on 2026-12-26
--
-- Existing rows: unchanged. Apply before deploying the server that uses it.
--
-- Rollback:
--   drop function public.report_app_error(text, text, text, text, text); drop table public.app_errors;
-- ============================================================
begin;
set local lock_timeout = '5s';

create table public.app_errors (
  id       uuid primary key default gen_random_uuid(),
  key      text not null unique,
  page     text not null,
  message  text not null,
  frames   text not null default '',
  device   text not null default '',
  times    integer not null default 1,
  first_at timestamptz not null default now(),
  last_at  timestamptz not null default now(),
  told_at  timestamptz,
  constraint app_errors_size check (char_length(key) <= 64 and char_length(page) <= 60 and char_length(message) <= 300
    and char_length(frames) <= 1500 and char_length(device) <= 40)
);
create index idx_app_errors_last on public.app_errors (last_at desc);

alter table public.app_errors enable row level security;
revoke all on public.app_errors from public, anon, authenticated;
grant select, insert, update, delete on public.app_errors to service_role;
create trigger trg_server_only before insert or update or delete on public.app_errors
  for each row execute function private.reject_client_writes();

-- Anyone can send a report, so there is a ceiling: 300 different problems, and one notice an hour.
create function public.report_app_error(p_key text, p_page text, p_message text, p_frames text, p_device text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('app_errors'));
  update public.app_errors set times = times + 1, last_at = now(), device = p_device where key = p_key;
  if found then return false; end if;
  delete from public.app_errors where last_at < now() - interval '30 days';
  if (select count(*) from public.app_errors) >= 300 then return false; end if;
  insert into public.app_errors (key, page, message, frames, device) values (p_key, p_page, p_message, p_frames, p_device) returning id into v_id;
  if exists (select 1 from public.app_errors where told_at > now() - interval '1 hour') then return false; end if;
  update public.app_errors set told_at = now() where id = v_id;
  return true;
end $$;
revoke all on function public.report_app_error(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.report_app_error(text, text, text, text, text) to service_role;

commit;
