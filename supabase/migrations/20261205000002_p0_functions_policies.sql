-- ============================================================
-- Phase 0 / 02: Membership helpers, hardened functions, policies
-- STATUS: PROPOSED. Not applied. Review before running.
-- Additive. Apply after 01 and BEFORE deploying the Phase 0 code.
-- ============================================================
begin;

-- ------------------------------------------------------------
-- 1. Helpers. SECURITY DEFINER so policies can consult
--    company_members without recursing into its own RLS.
--    "private" is not exposed through the Data API.
-- ------------------------------------------------------------
create or replace function private.is_super_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and system_role = 'SUPER_ADMIN'
  );
$$;

-- Role of the caller in a company; null if not an active member
-- or the company is suspended.
create or replace function private.company_role(p_company uuid)
returns text language sql stable security definer set search_path = '' as $$
  select m.role
  from public.company_members m
  join public.companies c on c.id = m.company_id
  where m.company_id = p_company
    and m.user_id = (select auth.uid())
    and m.status = 'ACTIVE'
    and c.status is distinct from 'SUSPENDED';
$$;

create or replace function private.is_company_member(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.company_role(p_company) is not null or private.is_super_admin();
$$;

create or replace function private.has_company_role(p_company uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.company_role(p_company) = any (p_roles), false)
      or private.is_super_admin();
$$;

create or replace function private.shares_company(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.company_members me
    join public.company_members them on them.company_id = me.company_id
    where me.user_id = (select auth.uid()) and me.status = 'ACTIVE'
      and them.user_id = p_user            and them.status = 'ACTIVE'
  );
$$;

create or replace function private.project_company(p_project uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select company_id from public.projects where id = p_project;
$$;

create or replace function private.can_access_task(p_task uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task and (
      private.has_company_role(t.company_id, array['OWNER','ADMIN','MANAGER'])
      or (private.is_company_member(t.company_id)
          and (select auth.uid()) in (t.assigned_to, t.created_by))
    )
  );
$$;

-- Mirrors server/utils/roles.js. Keep both in step.
-- Approved 2026-12-08: Managers cannot invite or assign roles (B3).
create or replace function private.role_can_assign(p_actor text, p_role text)
returns boolean language sql immutable set search_path = '' as $$
  select case p_actor
    when 'OWNER' then p_role in ('OWNER','ADMIN','MANAGER','EMPLOYEE')
    when 'ADMIN' then p_role in ('MANAGER','EMPLOYEE')
    else false
  end;
$$;

-- ------------------------------------------------------------
-- 2. Direct messages need two recorded participants
-- ------------------------------------------------------------
alter table public.chats
  add column if not exists initiator_user_id uuid references auth.users(id) on delete cascade;

create unique index if not exists chats_direct_pair_idx
  on public.chats (
    company_id,
    least(initiator_user_id, recipient_user_id),
    greatest(initiator_user_id, recipient_user_id)
  )
  where type = 'DIRECT' and initiator_user_id is not null and recipient_user_id is not null;

create or replace function private.can_access_chat(p_chat uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chats c
    where c.id = p_chat
      and private.is_company_member(c.company_id)
      and (c.type is distinct from 'DIRECT'
           or (select auth.uid()) in (c.initiator_user_id, c.recipient_user_id))
  );
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function
  private.is_super_admin(),
  private.company_role(uuid),
  private.is_company_member(uuid),
  private.has_company_role(uuid, text[]),
  private.shares_company(uuid),
  private.project_company(uuid),
  private.can_access_task(uuid),
  private.can_access_chat(uuid)
to authenticated;

-- ------------------------------------------------------------
-- 3. Existing functions: pinned search_path
-- ------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_base     text;
  v_username text;
  v_name     text;
begin
  v_base := lower(regexp_replace(
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1), 'user'),
    '[^a-zA-Z0-9_.]', '', 'g'));
  if length(v_base) < 3 then v_base := 'user'; end if;
  v_base := left(v_base, 24);
  v_username := v_base;

  while exists (select 1 from public.profiles where lower(username) = v_username) loop
    v_username := v_base || '_' || substr(md5(random()::text), 1, 6);
  end loop;

  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data->>'name'), ''),
    split_part(new.email, '@', 1),
    v_username);

  insert into public.profiles (id, name, username, system_role)
  values (new.id, v_name, v_username, 'USER')
  on conflict (id) do nothing;

  return new;
end $$;

create or replace function public.update_project_progress()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_project_id uuid;
  v_total      int;
  v_completed  int;
begin
  v_project_id := coalesce(new.project_id, old.project_id);
  if v_project_id is null then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and old.status = new.status
     and old.project_id is not distinct from new.project_id then
    return new;
  end if;

  select count(*), count(*) filter (where status = 'COMPLETED')
    into v_total, v_completed
    from public.tasks where project_id = v_project_id;

  update public.projects
     set progress   = case when v_total > 0 then round((v_completed::numeric / v_total) * 100) else 0 end,
         updated_at = now()
   where id = v_project_id;

  return coalesce(new, old);
end $$;

create or replace function public.update_follow_counts()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.status in ('FOLLOWING', 'ACCEPTED') then
    update public.profiles set following_count = following_count + 1 where id = new.requester_id;
    update public.profiles set followers_count = followers_count + 1 where id = new.recipient_id;
  elsif tg_op = 'UPDATE' and old.status = 'PENDING' and new.status = 'ACCEPTED' then
    update public.profiles set following_count = following_count + 1 where id = new.requester_id;
    update public.profiles set followers_count = followers_count + 1 where id = new.recipient_id;
  elsif tg_op = 'DELETE' and old.status in ('FOLLOWING', 'ACCEPTED') then
    update public.profiles set following_count = greatest(following_count - 1, 0) where id = old.requester_id;
    update public.profiles set followers_count = greatest(followers_count - 1, 0) where id = old.recipient_id;
  end if;
  return coalesce(new, old);
end $$;

create or replace function public.sync_company_verification_status()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'APPROVED' then
    update public.companies set is_verified = true,  verification_status = 'VERIFIED', updated_at = now() where id = new.company_id;
  elsif new.status = 'REJECTED' then
    update public.companies set is_verified = false, verification_status = 'REJECTED', updated_at = now() where id = new.company_id;
  elsif new.status = 'PENDING' then
    update public.companies set verification_status = 'PENDING', updated_at = now() where id = new.company_id;
  end if;
  return new;
end $$;

-- ------------------------------------------------------------
-- 4. New functions
-- ------------------------------------------------------------
-- Replaces search_users_global (dropped in 03). Identity comes from the JWT.
create or replace function public.search_users(search_query text)
returns table (
  id uuid, name text, username text, bio text, avatar_url text,
  is_public boolean, followers_count integer, following_count integer,
  connection_status text
)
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
    and length(btrim(search_query)) >= 2
    and (p.name ilike '%' || q.term || '%' or p.username ilike '%' || q.term || '%')
  order by case when p.username ilike q.term || '%' then 0 else 1 end, p.name
  limit 20;
$$;

-- Server only: exact email match, for sending invitations.
create or replace function public.find_user_id_by_email(p_email text)
returns uuid language sql stable security definer set search_path = '' as $$
  select id from auth.users where lower(email) = lower(btrim(p_email)) limit 1;
$$;

-- Server only: atomic invitation acceptance.
create or replace function public.accept_invitation(p_token text, p_user_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_inv         public.invitations%rowtype;
  v_sender_role text;
  v_department  uuid;
begin
  select * into v_inv from public.invitations where token = p_token for update;

  if not found or v_inv.status <> 'PENDING' then return 'INVALID'; end if;
  if v_inv.recipient_user_id is distinct from p_user_id then return 'NOT_RECIPIENT'; end if;
  if v_inv.expires_at <= now() then
    update public.invitations set status = 'EXPIRED' where id = v_inv.id;
    return 'EXPIRED';
  end if;
  if not exists (select 1 from public.companies
                 where id = v_inv.company_id and status is distinct from 'SUSPENDED') then
    return 'COMPANY_UNAVAILABLE';
  end if;

  -- The sender must STILL be allowed to grant this role.
  if not exists (select 1 from public.profiles
                 where id = v_inv.sender_id and system_role = 'SUPER_ADMIN') then
    select role into v_sender_role from public.company_members
     where company_id = v_inv.company_id and user_id = v_inv.sender_id and status = 'ACTIVE';
    if not coalesce(private.role_can_assign(v_sender_role, v_inv.role), false) then
      return 'SENDER_NOT_AUTHORIZED';
    end if;
  elsif v_inv.role not in ('OWNER','ADMIN','MANAGER','EMPLOYEE') then
    return 'SENDER_NOT_AUTHORIZED';
  end if;

  if exists (select 1 from public.company_members
             where company_id = v_inv.company_id and user_id = p_user_id and status = 'ACTIVE') then
    update public.invitations set status = 'ACCEPTED' where id = v_inv.id;
    return 'ALREADY_MEMBER';
  end if;

  select id into v_department from public.departments
   where id = v_inv.department_id and company_id = v_inv.company_id;

  insert into public.company_members (company_id, user_id, role, department_id, status)
  values (v_inv.company_id, p_user_id, v_inv.role, v_department, 'ACTIVE')
  on conflict (company_id, user_id) do update
    set role = excluded.role, department_id = excluded.department_id, status = 'ACTIVE';

  update public.invitations set status = 'ACCEPTED' where id = v_inv.id;
  return 'ACCEPTED';
end $$;

revoke execute on function
  public.handle_new_user(),
  public.update_project_progress(),
  public.update_follow_counts(),
  public.sync_company_verification_status(),
  public.search_users(text),
  public.find_user_id_by_email(text),
  public.accept_invitation(text, uuid)
from public, anon, authenticated;

grant execute on function public.search_users(text)            to authenticated;
grant execute on function public.find_user_id_by_email(text)   to service_role;
grant execute on function public.accept_invitation(text, uuid) to service_role;

-- ------------------------------------------------------------
-- 5. Read policies. No table grants accompany these, so they are
--    inert until a later migration grants SELECT for a feature.
--    There are deliberately NO write policies: writes go through
--    the server.
-- ------------------------------------------------------------
create policy p0_companies_select on public.companies for select to authenticated
  using (private.is_company_member(id) or owner_id = (select auth.uid()));

create policy p0_company_members_select on public.company_members for select to authenticated
  using (user_id = (select auth.uid()) or private.is_company_member(company_id));

create policy p0_departments_select on public.departments for select to authenticated
  using (private.is_company_member(company_id));

create policy p0_projects_select on public.projects for select to authenticated
  using (private.is_company_member(company_id));

create policy p0_project_members_select on public.project_members for select to authenticated
  using (private.is_company_member(private.project_company(project_id)));

create policy p0_tasks_select on public.tasks for select to authenticated
  using (private.has_company_role(company_id, array['OWNER','ADMIN','MANAGER'])
         or (private.is_company_member(company_id)
             and (select auth.uid()) in (assigned_to, created_by)));

create policy p0_subtasks_select on public.subtasks for select to authenticated
  using (private.can_access_task(task_id)
         or (private.is_company_member(company_id) and assigned_to = (select auth.uid())));

create policy p0_proof_select on public.proof_of_work for select to authenticated
  using (private.can_access_task(task_id));

create policy p0_rejections_select on public.task_rejections for select to authenticated
  using (private.can_access_task(task_id));

create policy p0_attendance_select on public.attendance for select to authenticated
  using ((user_id = (select auth.uid()) and private.is_company_member(company_id))
         or private.has_company_role(company_id, array['OWNER','ADMIN','MANAGER']));

create policy p0_leaves_select on public.leaves for select to authenticated
  using ((user_id = (select auth.uid()) and private.is_company_member(company_id))
         or private.has_company_role(company_id, array['OWNER','ADMIN','MANAGER']));

create policy p0_chats_select on public.chats for select to authenticated
  using (private.can_access_chat(id));

create policy p0_messages_select on public.messages for select to authenticated
  using (private.can_access_chat(chat_id));

create policy p0_invitations_select on public.invitations for select to authenticated
  using (recipient_user_id = (select auth.uid())
         or private.has_company_role(company_id, array['OWNER','ADMIN','MANAGER']));

create policy p0_notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy p0_activity_select on public.activity_logs for select to authenticated
  using (private.has_company_role(company_id, array['OWNER','ADMIN']));

create policy p0_verifications_select on public.company_verifications for select to authenticated
  using (private.has_company_role(company_id, array['OWNER','ADMIN']));

create policy p0_connections_select on public.profile_connections for select to authenticated
  using ((select auth.uid()) in (requester_id, recipient_id));

commit;
