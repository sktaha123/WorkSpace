-- ============================================================
-- Phase 27 / 47: delete my account, and hand over a company (docs/delete-account.md)
--
--   profiles.closing_at   when the person asked to delete the account. Null for everyone else, and it stays after the end.
--   profiles.closing      what is needed to undo it within 7 days: { name, members: [id], groups: [chat_members row] }
--   profiles.erased_at    when their details were removed for good
--
--   close_account(user)   closes it now: no company, no session, no phone alerts. Refused while they own a company.
--   keep_account(user)    puts everything back, within 7 days
--   erase_account(user)   after 7 days: removes the sign-in and the personal details. The row itself stays, because
--                         most tables delete their rows together with the user, and the work belongs to the company.
--   hand_over_company     the new person becomes the owner, the old one an admin, in one step
--
-- STATUS: APPLIED to the live database on 2026-12-26
--
-- Existing rows: unchanged. The server from before keeps working. Apply before deploying the server that uses it.
--
-- Rollback (accounts that were already erased cannot come back):
--   drop function public.close_account(uuid), public.keep_account(uuid), public.erase_account(uuid),
--     public.hand_over_company(uuid, uuid, uuid);
--   drop index public.idx_profiles_closing; alter table public.profiles drop column closing_at, drop column closing, drop column erased_at;
--   and private.protect_owner_membership, public.search_users, public.find_user_id_by_email from the earlier migrations.
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.profiles
  add column closing_at timestamptz,
  add column closing    jsonb,
  add column erased_at  timestamptz,
  add constraint profiles_closing_check check (
    (closing is null or closing_at is not null) and (erased_at is null or (closing_at is not null and closing is null)));
create index idx_profiles_closing on public.profiles (closing_at) where closing_at is not null and erased_at is null;

-- An owner still cannot be demoted, except by handing over this very company (set only inside hand_over_company).
create or replace function private.protect_owner_membership() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.role = 'OWNER' and (
       new.role       is distinct from 'OWNER'
    or new.status     is distinct from 'ACTIVE'
    or new.user_id    is distinct from old.user_id
    or new.company_id is distinct from old.company_id
  ) and coalesce(current_setting('goalstrand.hand_over', true), '') <> old.id::text then
    raise exception 'owner membership cannot be demoted or deactivated'
      using errcode = '42501';
  end if;
  return new;
end $$;

create function public.hand_over_company(p_company uuid, p_from uuid, p_to uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_from public.company_members%rowtype;
  v_to   public.company_members%rowtype;
begin
  if p_from = p_to then return 'SAME_PERSON'; end if;
  -- The same lock as close_account, so nobody becomes the owner while leaving.
  perform 1 from public.profiles where id in (p_from, p_to) order by id for update;
  if exists (select 1 from public.profiles where id = p_to and closing_at is not null) then return 'NOT_A_MEMBER'; end if;
  perform 1 from public.companies where id = p_company for update;

  select * into v_from from public.company_members where company_id = p_company and user_id = p_from for update;
  if not found or v_from.role <> 'OWNER' or v_from.status <> 'ACTIVE' then return 'NOT_OWNER'; end if;
  select * into v_to from public.company_members where company_id = p_company and user_id = p_to for update;
  if not found or v_to.status <> 'ACTIVE' then return 'NOT_A_MEMBER'; end if;

  update public.company_members set role = 'OWNER' where id = v_to.id;
  update public.companies set owner_id = p_to where id = p_company;
  perform set_config('goalstrand.hand_over', v_from.id::text, true);
  update public.company_members set role = 'ADMIN' where id = v_from.id;
  perform set_config('goalstrand.hand_over', '', true);
  return 'DONE';
end $$;

create function public.close_account(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_person  public.profiles%rowtype;
  v_names   jsonb;
  v_members uuid[];
  v_groups  jsonb;
  v_left    jsonb;
begin
  select * into v_person from public.profiles where id = p_user for update;
  if not found then return jsonb_build_object('status', 'NOT_FOUND'); end if;
  if v_person.closing_at is not null then return jsonb_build_object('status', 'CLOSING'); end if;
  if v_person.system_role = 'SUPER_ADMIN' then return jsonb_build_object('status', 'SUPER_ADMIN'); end if;
  perform 1 from public.company_members where user_id = p_user for update;

  select jsonb_agg(c.name order by c.name) into v_names from public.companies c
    where c.owner_id = p_user or exists (select 1 from public.company_members m
      where m.company_id = c.id and m.user_id = p_user and m.role = 'OWNER' and m.status = 'ACTIVE');
  if v_names is not null then return jsonb_build_object('status', 'OWNER', 'companies', v_names); end if;

  select array_agg(id) into v_members from public.company_members where user_id = p_user and status = 'ACTIVE';
  v_members := coalesce(v_members, '{}');
  -- Leaving a company takes a person out of its groups, so remember those first.
  select coalesce(jsonb_agg(to_jsonb(g)), '[]') into v_groups from public.chat_members g where g.user_id = p_user;

  -- Open work shows up at once as work that needs someone else.
  update public.tasks t set stuck_reason = 'OTHER', stuck_note = 'Needs a new person', stuck_at = now()
    from public.company_members m
    where m.id = any (v_members) and t.company_id = m.company_id and t.assigned_to = p_user
      and t.status in ('TODO', 'IN_PROGRESS') and t.stuck_reason is null;
  select coalesce(jsonb_agg(jsonb_build_object('id', m.company_id, 'tasks', (select count(*) from public.tasks t
      where t.company_id = m.company_id and t.assigned_to = p_user and t.status in ('TODO', 'IN_PROGRESS')))), '[]')
    into v_left from public.company_members m where m.id = any (v_members);

  update public.company_members set status = 'INACTIVE' where id = any (v_members);
  delete from public.join_requests where user_id = p_user and status = 'PENDING';
  delete from public.push_subscriptions where user_id = p_user;
  update public.profiles set closing_at = now(), name = v_person.name || ' (left)',
      closing = jsonb_build_object('name', v_person.name, 'members', to_jsonb(v_members), 'groups', v_groups)
    where id = p_user;
  delete from auth.sessions where user_id = p_user; -- signed out everywhere
  return jsonb_build_object('status', 'CLOSED', 'name', v_person.name, 'companies', v_left);
end $$;

create function public.keep_account(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_person public.profiles%rowtype;
  v_back   jsonb;
begin
  select * into v_person from public.profiles where id = p_user for update;
  if not found or v_person.closing_at is null then return jsonb_build_object('status', 'OPEN'); end if;
  if v_person.erased_at is not null or v_person.closing_at <= now() - interval '7 days' then
    return jsonb_build_object('status', 'TOO_LATE');
  end if;

  with back as (
    update public.company_members set status = 'ACTIVE'
      where user_id = p_user and status = 'INACTIVE' and id in (select jsonb_array_elements_text(v_person.closing -> 'members')::uuid)
      returning company_id)
  select coalesce(jsonb_agg(company_id), '[]') into v_back from back;

  insert into public.chat_members (chat_id, user_id, added_by, added_at)
    select g.chat_id, p_user, (select p.id from public.profiles p where p.id = g.added_by), g.added_at
    from jsonb_populate_recordset(null::public.chat_members, v_person.closing -> 'groups') g
    join public.chats c on c.id = g.chat_id
    where v_back ? c.company_id::text
    on conflict (chat_id, user_id) do update set added_at = excluded.added_at, added_by = excluded.added_by;

  update public.tasks set stuck_reason = null, stuck_note = null, stuck_at = null
    where assigned_to = p_user and stuck_reason = 'OTHER' and stuck_note = 'Needs a new person';
  update public.profiles set closing_at = null, closing = null, name = v_person.closing ->> 'name' where id = p_user;
  return jsonb_build_object('status', 'KEPT', 'companies', v_back);
end $$;

create function public.erase_account(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_person public.profiles%rowtype;
begin
  select * into v_person from public.profiles where id = p_user for update;
  if not found or v_person.closing_at is null or v_person.erased_at is not null
     or v_person.closing_at > now() - interval '7 days' then return false; end if;
  if exists (select 1 from public.companies where owner_id = p_user)
     or exists (select 1 from public.company_members where user_id = p_user and role = 'OWNER') then return false; end if;

  delete from public.notifications where user_id = p_user;
  delete from public.push_subscriptions where user_id = p_user;
  delete from public.profile_connections where requester_id = p_user or recipient_id = p_user;
  delete from public.invitations where recipient_user_id = p_user;
  delete from public.join_requests where user_id = p_user;
  delete from public.chat_reads where user_id = p_user;
  delete from public.message_hides where user_id = p_user;
  delete from public.task_reminders where user_id = p_user;
  delete from public.project_members where user_id = p_user;
  delete from public.company_members where user_id = p_user;
  update public.departments set manager_id = null where manager_id = p_user;

  update public.profiles set
      username = 'left_' || replace(p_user::text, '-', ''), bio = null, skills = null, phone = null, avatar_url = null, resume_url = null,
      is_public = false, privacy_settings = default, social_links = '{}', followers_count = 0, following_count = 0,
      closing = null, erased_at = now()
    where id = p_user;

  delete from auth.sessions where user_id = p_user;
  delete from auth.identities where user_id = p_user;
  delete from auth.one_time_tokens where user_id = p_user;
  delete from auth.mfa_factors where user_id = p_user;
  delete from auth.flow_state where user_id = p_user;
  update auth.users set
      email = null, phone = null, encrypted_password = '', email_confirmed_at = null, phone_confirmed_at = null,
      email_change = '', email_change_token_new = '', email_change_token_current = '', phone_change = '', phone_change_token = '',
      confirmation_token = '', recovery_token = '', reauthentication_token = '',
      raw_user_meta_data = '{}', raw_app_meta_data = '{}', banned_until = now() + interval '100 years', updated_at = now()
    where id = p_user;
  return true;
end $$;

-- People who are leaving are not found any more. Otherwise as before.
create or replace function public.search_users(search_query text)
returns table (id uuid, name text, username text, bio text, avatar_url text, is_public boolean, followers_count integer, following_count integer, connection_status text)
language sql stable security definer set search_path = '' as $$
  with q as (
    select replace(replace(replace(left(btrim(search_query), 64),
           '\', '\\'), '%', '\%'), '_', '\_') as term
  )
  select p.id, p.name, p.username,
         case when p.is_public or p.id = (select auth.uid()) then p.bio end,
         p.avatar_url, p.is_public, p.followers_count, p.following_count,
         coalesce(pc.status, 'NONE')
  from public.profiles p
  cross join q
  left join public.profile_connections pc
    on pc.requester_id = (select auth.uid()) and pc.recipient_id = p.id
  where (select auth.uid()) is not null
    and p.id <> (select auth.uid())
    and p.closing_at is null
    and length(btrim(search_query)) >= 2
    and (p.name ilike '%' || q.term || '%' or p.username ilike '%' || q.term || '%')
  order by case when p.username ilike q.term || '%' then 0 else 1 end, p.name
  limit 20;
$$;

create or replace function public.find_user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u join public.profiles p on p.id = u.id and p.closing_at is null
  where lower(u.email) = lower(btrim(p_email)) limit 1;
$$;

revoke all on function public.close_account(uuid), public.keep_account(uuid), public.erase_account(uuid),
  public.hand_over_company(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.close_account(uuid), public.keep_account(uuid), public.erase_account(uuid),
  public.hand_over_company(uuid, uuid, uuid) to service_role;

commit;
