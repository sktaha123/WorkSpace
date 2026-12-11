-- ============================================================
-- BASELINE (decision D5). Read-only snapshot of the live schema after Phase 0 and Phase 1
-- (migrations 01-11 applied), taken 2026-12-11 with a query like supabase/ops/export_schema.sql
-- extended to include the private schema functions.
--
-- This is a REFERENCE, not a migration: it documents the schema as it stands and is the
-- starting point for future diffs. Known limits: no sequences, views or materialised views
-- (none exist); Auth settings, API keys and Dashboard options are not in the database;
-- policies on storage.objects are not included. Contains no row data, only row counts.
-- ============================================================
-- WorkSphere baseline schema snapshot, after Phase 1 (migrations 01-11 applied)
-- server_version 17.6
-- extensions: pg_stat_statements 1.11, pgcrypto 1.3, plpgsql 1.0, supabase_vault 0.3.1, uuid-ossp 1.1
create table public.activity_logs (id uuid default uuid_generate_v4() not null, company_id uuid not null, user_id uuid not null, action text not null, details text, created_at timestamp with time zone default now());
create table public.attendance (id uuid default uuid_generate_v4() not null, company_id uuid not null, user_id uuid not null, date date not null, clock_in timestamp with time zone, clock_out timestamp with time zone, duration_minutes integer default 0, status text default 'PRESENT'::text, created_at timestamp with time zone default now(), auto_closed boolean default false);
create table public.chats (id uuid default uuid_generate_v4() not null, company_id uuid not null, type text default 'COMPANY'::text, name text, created_at timestamp with time zone default now(), category text default 'GENERAL'::text, recipient_user_id uuid, initiator_user_id uuid);
create table public.companies (id uuid default uuid_generate_v4() not null, name text not null, logo text, description text, website text, industry text, unique_id text not null, invite_code text not null, owner_id uuid not null, status text default 'ACTIVE'::text, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), company_type text default 'OFFICE'::text, email text, phone text, address text, city text, state text, country text, postal_code text, employee_count integer default 0, social_links jsonb default '{}'::jsonb, is_verified boolean default false, verification_status text default 'UNVERIFIED'::text);
create table public.company_members (id uuid default uuid_generate_v4() not null, company_id uuid not null, user_id uuid not null, role text default 'EMPLOYEE'::text, department_id uuid, status text default 'ACTIVE'::text, joined_at timestamp with time zone default now(), directory_visible boolean default true);
create table public.company_verifications (id uuid default uuid_generate_v4() not null, company_id uuid not null, submitted_by uuid not null, identity_holder_name text not null, business_registration_number text not null, company_document_link text not null, additional_notes text, status text default 'PENDING'::text not null, reviewed_by uuid, rejection_reason text, reviewed_at timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.departments (id uuid default uuid_generate_v4() not null, company_id uuid not null, name text not null, description text, manager_id uuid, created_at timestamp with time zone default now());
create table public.invitations (id uuid default uuid_generate_v4() not null, company_id uuid not null, sender_id uuid not null, recipient_email text, recipient_username text, role text default 'EMPLOYEE'::text, department_id uuid, token text not null, status text default 'PENDING'::text, expires_at timestamp with time zone not null, created_at timestamp with time zone default now(), message text, recipient_user_id uuid);
create table public.leaves (id uuid default uuid_generate_v4() not null, company_id uuid not null, user_id uuid not null, leave_type text default 'CASUAL'::text, start_date date not null, end_date date not null, reason text not null, status text default 'PENDING'::text, reviewed_by uuid, reviewer_comment text, created_at timestamp with time zone default now());
create table public.messages (id uuid default uuid_generate_v4() not null, chat_id uuid not null, sender_id uuid not null, content text, file_url text, file_name text, created_at timestamp with time zone default now(), reactions jsonb default '[]'::jsonb);
create table public.notifications (id uuid default uuid_generate_v4() not null, user_id uuid not null, company_id uuid, title text not null, message text not null, type text default 'GENERAL'::text, link text, is_read boolean default false, created_at timestamp with time zone default now(), related_entity_id uuid, entity_type text, meta jsonb);
create table public.profile_connections (id uuid default uuid_generate_v4() not null, requester_id uuid not null, recipient_id uuid not null, status text default 'PENDING'::text not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.profiles (id uuid not null, name text not null, username text not null, bio text, skills text, phone text, avatar_url text, resume_url text, system_role text default 'USER'::text, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), is_public boolean default true, privacy_settings jsonb default '{"hide_bio": false, "hide_phone": false, "hide_skills": false, "hide_companies": false}'::jsonb, social_links jsonb default '{}'::jsonb, followers_count integer default 0, following_count integer default 0);
create table public.project_members (id uuid default uuid_generate_v4() not null, project_id uuid not null, user_id uuid not null, role text default 'MEMBER'::text, joined_at timestamp with time zone default now());
create table public.projects (id uuid default uuid_generate_v4() not null, company_id uuid not null, name text not null, description text, priority text default 'MEDIUM'::text, status text default 'IN_PROGRESS'::text, deadline timestamp with time zone, budget numeric(12,2) default 0.00, progress integer default 0, created_by uuid, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), due_date timestamp with time zone);
create table public.proof_of_work (id uuid default gen_random_uuid() not null, task_id uuid not null, submitted_by uuid, image_urls text[] default '{}'::text[], document_links text[] default '{}'::text[], notes text, created_at timestamp with time zone default now());
create table public.subtasks (id uuid default uuid_generate_v4() not null, task_id uuid not null, company_id uuid not null, title text not null, status text default 'TODO'::text not null, assigned_to uuid, created_by uuid, due_date timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.task_comments (id uuid default gen_random_uuid() not null, task_id uuid not null, user_id uuid, content text not null, created_at timestamp with time zone default now() not null);
create table public.task_files (id uuid default gen_random_uuid() not null, task_id uuid not null, file_name text not null, file_path text not null, file_type text, file_size integer, uploaded_by uuid, uploaded_at timestamp with time zone default now() not null);
create table public.task_rejections (id uuid default gen_random_uuid() not null, task_id uuid not null, rejected_by uuid, reason text not null, created_at timestamp with time zone default now());
create table public.tasks (id uuid default uuid_generate_v4() not null, company_id uuid not null, project_id uuid, title text not null, description text, status text default 'TODO'::text, priority text default 'medium'::text, deadline timestamp with time zone, assigned_to uuid, created_by uuid, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), checklists jsonb default '[]'::jsonb, permissions jsonb default '{"can_edit_task": true, "can_mark_complete": true, "can_reassign_task": false, "can_create_subtasks": true, "can_invite_collaborators": false}'::jsonb, parent_task_id uuid, verification_image_url text, verification_note text, verification_status text default 'NONE'::text, effort_points integer default 1, due_date timestamp with time zone, submitted_at timestamp with time zone, reviewed_at timestamp with time zone, rejection_count integer default 0, is_late boolean default false);
alter table public.activity_logs add constraint activity_logs_pkey PRIMARY KEY (id);
alter table public.attendance add constraint attendance_pkey PRIMARY KEY (id);
alter table public.chats add constraint chats_pkey PRIMARY KEY (id);
alter table public.companies add constraint companies_pkey PRIMARY KEY (id);
alter table public.company_members add constraint company_members_pkey PRIMARY KEY (id);
alter table public.company_verifications add constraint company_verifications_pkey PRIMARY KEY (id);
alter table public.departments add constraint departments_pkey PRIMARY KEY (id);
alter table public.invitations add constraint invitations_pkey PRIMARY KEY (id);
alter table public.leaves add constraint leaves_pkey PRIMARY KEY (id);
alter table public.messages add constraint messages_pkey PRIMARY KEY (id);
alter table public.notifications add constraint notifications_pkey PRIMARY KEY (id);
alter table public.profile_connections add constraint profile_connections_pkey PRIMARY KEY (id);
alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);
alter table public.project_members add constraint project_members_pkey PRIMARY KEY (id);
alter table public.projects add constraint projects_pkey PRIMARY KEY (id);
alter table public.proof_of_work add constraint proof_of_work_pkey PRIMARY KEY (id);
alter table public.subtasks add constraint subtasks_pkey PRIMARY KEY (id);
alter table public.task_comments add constraint task_comments_pkey PRIMARY KEY (id);
alter table public.task_files add constraint task_files_pkey PRIMARY KEY (id);
alter table public.task_rejections add constraint task_rejections_pkey PRIMARY KEY (id);
alter table public.tasks add constraint tasks_pkey PRIMARY KEY (id);
alter table public.attendance add constraint attendance_company_id_user_id_date_key UNIQUE (company_id, user_id, date);
alter table public.companies add constraint companies_invite_code_key UNIQUE (invite_code);
alter table public.companies add constraint companies_unique_id_key UNIQUE (unique_id);
alter table public.company_members add constraint company_members_company_id_user_id_key UNIQUE (company_id, user_id);
alter table public.invitations add constraint invitations_token_key UNIQUE (token);
alter table public.profile_connections add constraint unique_connection UNIQUE (requester_id, recipient_id);
alter table public.profiles add constraint profiles_username_key UNIQUE (username);
alter table public.project_members add constraint unique_project_user UNIQUE (project_id, user_id);
alter table public.projects add constraint projects_id_company_key UNIQUE (id, company_id);
alter table public.tasks add constraint tasks_id_company_key UNIQUE (id, company_id);
alter table public.chats add constraint chats_category_check CHECK ((category = ANY (ARRAY['GENERAL'::text, 'DIRECT'::text])));
alter table public.chats add constraint chats_type_check CHECK ((type = ANY (ARRAY['COMPANY'::text, 'DIRECT'::text])));
alter table public.companies add constraint companies_company_type_check CHECK ((company_type = ANY (ARRAY['OFFICE'::text, 'REMOTE'::text, 'HYBRID'::text])));
alter table public.companies add constraint companies_status_check CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'SUSPENDED'::text])));
alter table public.company_members add constraint company_members_role_check CHECK ((role = ANY (ARRAY['OWNER'::text, 'ADMIN'::text, 'MANAGER'::text, 'EMPLOYEE'::text])));
alter table public.company_members add constraint company_members_status_check CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'INACTIVE'::text])));
alter table public.company_verifications add constraint company_verifications_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'REJECTED'::text])));
alter table public.invitations add constraint invitations_role_check CHECK ((role = ANY (ARRAY['OWNER'::text, 'ADMIN'::text, 'MANAGER'::text, 'EMPLOYEE'::text])));
alter table public.invitations add constraint invitations_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text, 'EXPIRED'::text, 'DECLINED'::text])));
alter table public.leaves add constraint leaves_leave_type_check CHECK ((leave_type = ANY (ARRAY['CASUAL'::text, 'SICK'::text, 'ANNUAL'::text, 'MATERNITY'::text])));
alter table public.leaves add constraint leaves_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'REJECTED'::text])));
alter table public.profile_connections add constraint profile_connections_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'FOLLOWING'::text, 'ACCEPTED'::text])));
alter table public.profiles add constraint profiles_system_role_check CHECK ((system_role = ANY (ARRAY['USER'::text, 'SUPER_ADMIN'::text])));
alter table public.project_members add constraint project_members_role_check CHECK ((role = ANY (ARRAY['LEAD'::text, 'MEMBER'::text])));
alter table public.projects add constraint projects_priority_check CHECK ((priority = ANY (ARRAY['CRITICAL'::text, 'HIGH'::text, 'MEDIUM'::text, 'LOW'::text])));
alter table public.projects add constraint projects_status_check CHECK ((status = ANY (ARRAY['IN_PROGRESS'::text, 'COMPLETED'::text])));
alter table public.subtasks add constraint subtasks_status_check CHECK ((status = ANY (ARRAY['TODO'::text, 'IN_PROGRESS'::text, 'COMPLETED'::text])));
alter table public.task_comments add constraint task_comments_content_len CHECK (((char_length(btrim(content)) >= 1) AND (char_length(btrim(content)) <= 5000)));
alter table public.task_files add constraint task_files_name_len CHECK (((char_length(file_name) >= 1) AND (char_length(file_name) <= 255)));
alter table public.task_files add constraint task_files_path_len CHECK (((char_length(file_path) >= 1) AND (char_length(file_path) <= 1024)));
alter table public.task_files add constraint task_files_size CHECK (((file_size IS NULL) OR ((file_size >= 0) AND (file_size <= 10485760))));
alter table public.tasks add constraint tasks_effort_points_check CHECK (((effort_points >= 1) AND (effort_points <= 5)));
alter table public.tasks add constraint tasks_priority_check CHECK ((priority = ANY (ARRAY['critical'::text, 'high'::text, 'medium'::text, 'low'::text])));
alter table public.tasks add constraint tasks_status_check CHECK ((status = ANY (ARRAY['TODO'::text, 'IN_PROGRESS'::text, 'REVIEW'::text, 'COMPLETED'::text])));
alter table public.tasks add constraint tasks_verification_status_check CHECK ((verification_status = ANY (ARRAY['NONE'::text, 'PENDING'::text, 'APPROVED'::text, 'REJECTED'::text])));
alter table public.activity_logs add constraint activity_logs_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table public.activity_logs add constraint activity_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.attendance add constraint attendance_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table public.attendance add constraint attendance_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.chats add constraint chats_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table public.chats add constraint chats_initiator_user_id_fkey FOREIGN KEY (initiator_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.chats add constraint chats_recipient_user_id_fkey FOREIGN KEY (recipient_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.companies add constraint companies_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.company_members add constraint company_members_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table public.company_members add constraint company_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.company_members add constraint fk_company_members_profiles FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.company_verifications add constraint company_verifications_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table public.company_verifications add constraint company_verifications_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.company_verifications add constraint company_verifications_submitted_by_fkey FOREIGN KEY (submitted_by) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.departments add constraint departments_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table public.departments add constraint departments_manager_id_fkey FOREIGN KEY (manager_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.invitations add constraint invitations_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table public.invitations add constraint invitations_department_id_fkey FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL;
alter table public.invitations add constraint invitations_recipient_user_id_fkey FOREIGN KEY (recipient_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.invitations add constraint invitations_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.leaves add constraint leaves_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table public.leaves add constraint leaves_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.leaves add constraint leaves_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.messages add constraint messages_chat_id_fkey FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE;
alter table public.messages add constraint messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.notifications add constraint notifications_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table public.notifications add constraint notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.profile_connections add constraint profile_connections_recipient_id_fkey FOREIGN KEY (recipient_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.profile_connections add constraint profile_connections_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.project_members add constraint project_members_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
alter table public.project_members add constraint project_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.projects add constraint projects_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table public.projects add constraint projects_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.proof_of_work add constraint proof_of_work_submitted_by_fkey FOREIGN KEY (submitted_by) REFERENCES profiles(id) ON DELETE SET NULL;
alter table public.proof_of_work add constraint proof_of_work_task_id_fkey FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE;
alter table public.subtasks add constraint subtasks_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.subtasks add constraint subtasks_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table public.subtasks add constraint subtasks_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.subtasks add constraint subtasks_task_company_fkey FOREIGN KEY (task_id, company_id) REFERENCES tasks(id, company_id) ON DELETE CASCADE;
alter table public.task_comments add constraint task_comments_task_id_fkey FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE;
alter table public.task_comments add constraint task_comments_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE SET NULL;
alter table public.task_files add constraint task_files_task_id_fkey FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE;
alter table public.task_files add constraint task_files_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES profiles(id) ON DELETE SET NULL;
alter table public.task_rejections add constraint task_rejections_rejected_by_fkey FOREIGN KEY (rejected_by) REFERENCES profiles(id) ON DELETE SET NULL;
alter table public.task_rejections add constraint task_rejections_task_id_fkey FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE;
alter table public.tasks add constraint tasks_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.tasks add constraint tasks_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table public.tasks add constraint tasks_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.tasks add constraint tasks_parent_task_id_fkey FOREIGN KEY (parent_task_id) REFERENCES tasks(id) ON DELETE CASCADE;
alter table public.tasks add constraint tasks_project_company_fkey FOREIGN KEY (project_id, company_id) REFERENCES projects(id, company_id) ON DELETE CASCADE;
CREATE INDEX idx_attendance_company_date ON public.attendance USING btree (company_id, date DESC);
CREATE INDEX idx_attendance_date ON public.attendance USING btree (date DESC);
CREATE INDEX idx_attendance_user_date ON public.attendance USING btree (user_id, date);
CREATE INDEX idx_company_members_company_id ON public.company_members USING btree (company_id);
CREATE INDEX idx_company_members_user_id ON public.company_members USING btree (user_id);
CREATE INDEX idx_company_verifications_company ON public.company_verifications USING btree (company_id);
CREATE INDEX idx_company_verifications_status ON public.company_verifications USING btree (status);
CREATE INDEX idx_invitations_token ON public.invitations USING btree (token);
CREATE INDEX idx_messages_chat_id ON public.messages USING btree (chat_id);
CREATE INDEX idx_notifications_created_at ON public.notifications USING btree (created_at DESC);
CREATE INDEX idx_notifications_entity ON public.notifications USING btree (related_entity_id);
CREATE INDEX idx_notifications_type ON public.notifications USING btree (type);
CREATE INDEX idx_notifications_user_id ON public.notifications USING btree (user_id);
CREATE INDEX idx_profile_connections_recipient ON public.profile_connections USING btree (recipient_id);
CREATE INDEX idx_profile_connections_requester ON public.profile_connections USING btree (requester_id);
CREATE INDEX idx_profile_connections_status ON public.profile_connections USING btree (status);
CREATE INDEX idx_profiles_is_public ON public.profiles USING btree (is_public);
CREATE INDEX idx_projects_company_id ON public.projects USING btree (company_id);
CREATE INDEX idx_projects_status ON public.projects USING btree (status);
CREATE INDEX idx_proof_of_work_task_id ON public.proof_of_work USING btree (task_id);
CREATE INDEX idx_subtasks_company_id ON public.subtasks USING btree (company_id);
CREATE INDEX idx_subtasks_task_id ON public.subtasks USING btree (task_id);
CREATE INDEX idx_task_rejections_task_id ON public.task_rejections USING btree (task_id);
CREATE INDEX idx_tasks_assigned_to ON public.tasks USING btree (assigned_to);
CREATE INDEX idx_tasks_company_id ON public.tasks USING btree (company_id);
CREATE INDEX idx_tasks_parent_task_id ON public.tasks USING btree (parent_task_id);
CREATE INDEX idx_tasks_perf_metrics ON public.tasks USING btree (company_id, status, created_at, reviewed_at);
CREATE INDEX idx_tasks_project_id ON public.tasks USING btree (project_id);
CREATE INDEX task_comments_task_created_idx ON public.task_comments USING btree (task_id, created_at DESC);
CREATE INDEX task_comments_user_idx ON public.task_comments USING btree (user_id) WHERE (user_id IS NOT NULL);
CREATE INDEX task_files_task_idx ON public.task_files USING btree (task_id);
CREATE INDEX task_files_uploader_idx ON public.task_files USING btree (uploaded_by) WHERE (uploaded_by IS NOT NULL);
CREATE UNIQUE INDEX chats_direct_pair_idx ON public.chats USING btree (company_id, LEAST(initiator_user_id, recipient_user_id), GREATEST(initiator_user_id, recipient_user_id)) WHERE ((type = 'DIRECT'::text) AND (initiator_user_id IS NOT NULL) AND (recipient_user_id IS NOT NULL));
CREATE OR REPLACE FUNCTION public.accept_invitation(p_token text, p_user_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$
;
CREATE OR REPLACE FUNCTION public.find_user_id_by_email(p_email text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select id from auth.users where lower(email) = lower(btrim(p_email)) limit 1;
$function$
;
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$
;
CREATE OR REPLACE FUNCTION public.search_users(search_query text)
 RETURNS TABLE(id uuid, name text, username text, bio text, avatar_url text, is_public boolean, followers_count integer, following_count integer, connection_status text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;
CREATE OR REPLACE FUNCTION public.sync_company_verification_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.status = 'APPROVED' then
    update public.companies set is_verified = true,  verification_status = 'VERIFIED', updated_at = now() where id = new.company_id;
  elsif new.status = 'REJECTED' then
    update public.companies set is_verified = false, verification_status = 'REJECTED', updated_at = now() where id = new.company_id;
  elsif new.status = 'PENDING' then
    update public.companies set verification_status = 'PENDING', updated_at = now() where id = new.company_id;
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.update_follow_counts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$
;
CREATE OR REPLACE FUNCTION public.update_project_progress()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_ids       uuid[] := '{}';
  v_id        uuid;
  v_total     int;
  v_completed int;
begin
  if tg_op = 'UPDATE' and old.status is not distinct from new.status
     and old.project_id is not distinct from new.project_id then
    return new;
  end if;

  if tg_op in ('INSERT', 'UPDATE') and new.project_id is not null then
    v_ids := array_append(v_ids, new.project_id);
  end if;
  if tg_op in ('UPDATE', 'DELETE') and old.project_id is not null
     and not (old.project_id = any (v_ids)) then
    v_ids := array_append(v_ids, old.project_id);
  end if;

  foreach v_id in array v_ids loop
    select count(*), count(*) filter (where status = 'COMPLETED')
      into v_total, v_completed
      from public.tasks where project_id = v_id;

    update public.projects
       set progress = case when v_total > 0 then round((v_completed::numeric / v_total) * 100) else 0 end,
           status   = case when v_total > 0 and v_completed = v_total then 'COMPLETED' else 'IN_PROGRESS' end
     where id = v_id;
  end loop;

  return coalesce(new, old);
end
$function$
;
CREATE OR REPLACE FUNCTION private.can_access_chat(p_chat uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.chats c
    where c.id = p_chat
      and private.is_company_member(c.company_id)
      and (c.type is distinct from 'DIRECT'
           or (select auth.uid()) in (c.initiator_user_id, c.recipient_user_id))
  );
$function$
;
CREATE OR REPLACE FUNCTION private.can_access_task(p_task uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task and (
      private.has_company_role(t.company_id, array['OWNER','ADMIN','MANAGER'])
      or (private.is_company_member(t.company_id)
          and (select auth.uid()) in (t.assigned_to, t.created_by))
    )
  );
$function$
;
CREATE OR REPLACE FUNCTION private.company_role(p_company uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.role
  from public.company_members m
  join public.companies c on c.id = m.company_id
  where m.company_id = p_company
    and m.user_id = (select auth.uid())
    and m.status = 'ACTIVE'
    and c.status is distinct from 'SUSPENDED';
$function$
;
CREATE OR REPLACE FUNCTION private.guard_company_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if coalesce(new.is_verified, false)
         or coalesce(new.verification_status, 'UNVERIFIED') <> 'UNVERIFIED'
         or coalesce(new.status, 'ACTIVE') <> 'ACTIVE' then
        raise exception 'protected company column' using errcode = '42501';
      end if;
    elsif new.id                  is distinct from old.id
       or new.owner_id            is distinct from old.owner_id
       or new.is_verified         is distinct from old.is_verified
       or new.verification_status is distinct from old.verification_status
       or new.status              is distinct from old.status
       or new.unique_id           is distinct from old.unique_id
       or new.invite_code         is distinct from old.invite_code then
      raise exception 'protected company column' using errcode = '42501';
    end if;
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION private.guard_profile_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if coalesce(new.system_role, 'USER') <> 'USER'
         or coalesce(new.followers_count, 0) <> 0
         or coalesce(new.following_count, 0) <> 0 then
        raise exception 'protected profile column' using errcode = '42501';
      end if;
    elsif new.id              is distinct from old.id
       or new.system_role     is distinct from old.system_role
       or new.followers_count is distinct from old.followers_count
       or new.following_count is distinct from old.following_count
       or new.created_at      is distinct from old.created_at then
      raise exception 'protected profile column' using errcode = '42501';
    end if;
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION private.has_company_role(p_company uuid, p_roles text[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(private.company_role(p_company) = any (p_roles), false)
      or private.is_super_admin();
$function$
;
CREATE OR REPLACE FUNCTION private.is_company_member(p_company uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.company_role(p_company) is not null or private.is_super_admin();
$function$
;
CREATE OR REPLACE FUNCTION private.is_super_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and system_role = 'SUPER_ADMIN'
  );
$function$
;
CREATE OR REPLACE FUNCTION private.project_company(p_project uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select company_id from public.projects where id = p_project;
$function$
;
CREATE OR REPLACE FUNCTION private.protect_owner_membership()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if old.role = 'OWNER' and (
       new.role       is distinct from 'OWNER'
    or new.status     is distinct from 'ACTIVE'
    or new.user_id    is distinct from old.user_id
    or new.company_id is distinct from old.company_id
  ) then
    raise exception 'owner membership cannot be demoted or deactivated'
      using errcode = '42501';
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION private.reject_client_writes()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if current_user in ('anon', 'authenticated') then
    raise exception '% is server-managed', tg_table_name using errcode = '42501';
  end if;
  return coalesce(new, old);
end $function$
;
CREATE OR REPLACE FUNCTION private.role_can_assign(p_actor text, p_role text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case p_actor
    when 'OWNER' then p_role in ('OWNER','ADMIN','MANAGER','EMPLOYEE')
    when 'ADMIN' then p_role in ('MANAGER','EMPLOYEE')
    else false
  end;
$function$
;
CREATE OR REPLACE FUNCTION private.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  new.updated_at := now();
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION private.shares_company(p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
    from public.company_members me
    join public.company_members them on them.company_id = me.company_id
    where me.user_id = (select auth.uid()) and me.status = 'ACTIVE'
      and them.user_id = p_user            and them.status = 'ACTIVE'
  );
$function$
;
CREATE TRIGGER trg_follow_counts AFTER INSERT OR DELETE OR UPDATE ON public.profile_connections FOR EACH ROW EXECUTE FUNCTION update_follow_counts();
CREATE TRIGGER trg_guard_company BEFORE INSERT OR UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION private.guard_company_columns();
CREATE TRIGGER trg_guard_profile BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION private.guard_profile_columns();
CREATE TRIGGER trg_project_progress AFTER INSERT OR DELETE OR UPDATE OF status, project_id ON public.tasks FOR EACH ROW EXECUTE FUNCTION update_project_progress();
CREATE TRIGGER trg_protect_owner BEFORE UPDATE ON public.company_members FOR EACH ROW EXECUTE FUNCTION private.protect_owner_membership();
CREATE TRIGGER trg_server_only BEFORE INSERT OR DELETE OR UPDATE ON public.company_members FOR EACH ROW EXECUTE FUNCTION private.reject_client_writes();
CREATE TRIGGER trg_server_only BEFORE INSERT OR DELETE OR UPDATE ON public.company_verifications FOR EACH ROW EXECUTE FUNCTION private.reject_client_writes();
CREATE TRIGGER trg_server_only BEFORE INSERT OR DELETE OR UPDATE ON public.invitations FOR EACH ROW EXECUTE FUNCTION private.reject_client_writes();
CREATE TRIGGER trg_server_only BEFORE INSERT OR DELETE OR UPDATE ON public.task_comments FOR EACH ROW EXECUTE FUNCTION private.reject_client_writes();
CREATE TRIGGER trg_server_only BEFORE INSERT OR DELETE OR UPDATE ON public.task_files FOR EACH ROW EXECUTE FUNCTION private.reject_client_writes();
CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.company_verifications FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.profile_connections FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.subtasks FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER trg_sync_verification AFTER INSERT OR UPDATE OF status ON public.company_verifications FOR EACH ROW EXECUTE FUNCTION sync_company_verification_status();
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
alter table public.activity_logs enable row level security;
alter table public.attendance enable row level security;
alter table public.chats enable row level security;
alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.company_verifications enable row level security;
alter table public.departments enable row level security;
alter table public.invitations enable row level security;
alter table public.leaves enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.profile_connections enable row level security;
alter table public.profiles enable row level security;
alter table public.project_members enable row level security;
alter table public.projects enable row level security;
alter table public.proof_of_work enable row level security;
alter table public.subtasks enable row level security;
alter table public.task_comments enable row level security;
alter table public.task_files enable row level security;
alter table public.task_rejections enable row level security;
alter table public.tasks enable row level security;
create policy p0_activity_select on public.activity_logs as permissive for select to authenticated using (private.has_company_role(company_id, ARRAY['OWNER'::text, 'ADMIN'::text]));
create policy p0_attendance_select on public.attendance as permissive for select to authenticated using ((((user_id = ( SELECT auth.uid() AS uid)) AND private.is_company_member(company_id)) OR private.has_company_role(company_id, ARRAY['OWNER'::text, 'ADMIN'::text, 'MANAGER'::text])));
create policy p0_chats_select on public.chats as permissive for select to authenticated using (private.can_access_chat(id));
create policy p0_companies_select on public.companies as permissive for select to authenticated using ((private.is_company_member(id) OR (owner_id = ( SELECT auth.uid() AS uid))));
create policy p0_company_members_select on public.company_members as permissive for select to authenticated using (((user_id = ( SELECT auth.uid() AS uid)) OR private.is_company_member(company_id)));
create policy p0_connections_select on public.profile_connections as permissive for select to authenticated using (((( SELECT auth.uid() AS uid) = requester_id) OR (( SELECT auth.uid() AS uid) = recipient_id)));
create policy p0_departments_select on public.departments as permissive for select to authenticated using (private.is_company_member(company_id));
create policy p0_invitations_select on public.invitations as permissive for select to authenticated using (((recipient_user_id = ( SELECT auth.uid() AS uid)) OR private.has_company_role(company_id, ARRAY['OWNER'::text, 'ADMIN'::text, 'MANAGER'::text])));
create policy p0_leaves_select on public.leaves as permissive for select to authenticated using ((((user_id = ( SELECT auth.uid() AS uid)) AND private.is_company_member(company_id)) OR private.has_company_role(company_id, ARRAY['OWNER'::text, 'ADMIN'::text, 'MANAGER'::text])));
create policy p0_messages_select on public.messages as permissive for select to authenticated using (private.can_access_chat(chat_id));
create policy p0_notifications_select on public.notifications as permissive for select to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy p0_profiles_select on public.profiles as permissive for select to authenticated using (((id = ( SELECT auth.uid() AS uid)) OR private.shares_company(id) OR private.is_super_admin()));
create policy p0_project_members_select on public.project_members as permissive for select to authenticated using (private.is_company_member(private.project_company(project_id)));
create policy p0_projects_select on public.projects as permissive for select to authenticated using (private.is_company_member(company_id));
create policy p0_proof_select on public.proof_of_work as permissive for select to authenticated using (private.can_access_task(task_id));
create policy p0_rejections_select on public.task_rejections as permissive for select to authenticated using (private.can_access_task(task_id));
create policy p0_subtasks_select on public.subtasks as permissive for select to authenticated using ((private.can_access_task(task_id) OR (private.is_company_member(company_id) AND (assigned_to = ( SELECT auth.uid() AS uid)))));
create policy p0_tasks_select on public.tasks as permissive for select to authenticated using ((private.has_company_role(company_id, ARRAY['OWNER'::text, 'ADMIN'::text, 'MANAGER'::text]) OR (private.is_company_member(company_id) AND ((( SELECT auth.uid() AS uid) = assigned_to) OR (( SELECT auth.uid() AS uid) = created_by)))));
create policy p0_verifications_select on public.company_verifications as permissive for select to authenticated using (private.has_company_role(company_id, ARRAY['OWNER'::text, 'ADMIN'::text]));
create policy p1_task_comments_select on public.task_comments as permissive for select to authenticated using (private.can_access_task(task_id));
create policy p1_task_files_select on public.task_files as permissive for select to authenticated using (private.can_access_task(task_id));
revoke all on public.activity_logs from public, anon, authenticated, service_role;
revoke all on public.attendance from public, anon, authenticated, service_role;
revoke all on public.chats from public, anon, authenticated, service_role;
revoke all on public.companies from public, anon, authenticated, service_role;
revoke all on public.company_members from public, anon, authenticated, service_role;
revoke all on public.company_verifications from public, anon, authenticated, service_role;
revoke all on public.departments from public, anon, authenticated, service_role;
revoke all on public.invitations from public, anon, authenticated, service_role;
revoke all on public.leaves from public, anon, authenticated, service_role;
revoke all on public.messages from public, anon, authenticated, service_role;
revoke all on public.notifications from public, anon, authenticated, service_role;
revoke all on public.profile_connections from public, anon, authenticated, service_role;
revoke all on public.profiles from public, anon, authenticated, service_role;
revoke all on public.project_members from public, anon, authenticated, service_role;
revoke all on public.projects from public, anon, authenticated, service_role;
revoke all on public.proof_of_work from public, anon, authenticated, service_role;
revoke all on public.subtasks from public, anon, authenticated, service_role;
revoke all on public.task_comments from public, anon, authenticated, service_role;
revoke all on public.task_files from public, anon, authenticated, service_role;
revoke all on public.task_rejections from public, anon, authenticated, service_role;
revoke all on public.tasks from public, anon, authenticated, service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.activity_logs to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.attendance to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.chats to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.companies to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.company_members to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.company_verifications to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.departments to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.invitations to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.leaves to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.messages to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.notifications to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.profile_connections to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.profiles to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.project_members to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.projects to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.proof_of_work to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.subtasks to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.task_comments to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.task_files to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.task_rejections to service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.tasks to service_role;
grant execute on function accept_invitation(text,uuid) to service_role;
grant execute on function find_user_id_by_email(text) to service_role;
grant execute on function handle_new_user() to service_role;
grant execute on function private.can_access_chat(uuid) to authenticated;
grant execute on function private.can_access_task(uuid) to authenticated;
grant execute on function private.company_role(uuid) to authenticated;
grant execute on function private.has_company_role(uuid,text[]) to authenticated;
grant execute on function private.is_company_member(uuid) to authenticated;
grant execute on function private.is_super_admin() to authenticated;
grant execute on function private.project_company(uuid) to authenticated;
grant execute on function private.shares_company(uuid) to authenticated;
grant execute on function search_users(text) to authenticated;
grant execute on function search_users(text) to service_role;
grant execute on function sync_company_verification_status() to service_role;
grant execute on function update_follow_counts() to service_role;
grant execute on function update_project_progress() to service_role;
-- bucket worksphere-avatars public=t file_size_limit=2097152 allowed_mime_types={image/jpeg,image/png,image/webp,image/gif}
-- bucket worksphere-files public=t file_size_limit=10485760 allowed_mime_types={image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation}
-- bucket worksphere-private public=f file_size_limit=10485760 allowed_mime_types={image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation}
-- publication supabase_realtime tables: (none)
-- rows public.activity_logs: 0
-- rows public.attendance: 12
-- rows public.chats: 6
-- rows public.companies: 4
-- rows public.company_members: 8
-- rows public.company_verifications: 1
-- rows public.departments: 1
-- rows public.invitations: 7
-- rows public.leaves: 1
-- rows public.messages: 3
-- rows public.notifications: 71
-- rows public.profile_connections: 4
-- rows public.profiles: 8
-- rows public.project_members: 4
-- rows public.projects: 4
-- rows public.proof_of_work: 0
-- rows public.subtasks: 5
-- rows public.task_comments: 0
-- rows public.task_files: 0
-- rows public.task_rejections: 0
-- rows public.tasks: 18
