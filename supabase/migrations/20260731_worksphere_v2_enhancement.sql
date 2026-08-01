-- ============================================================
-- WorkSphere V2 Enhancement Migration (v3 - SAFE)
-- No PL/pgSQL loops. No RETURNING INTO. No NOT NULL enforcement.
-- project_id is nullable; app layer enforces project selection.
-- ============================================================

-- ============================================================
-- SECTION 0: CREATE PROJECTS TABLE
-- (Must be created before tasks FK references it)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.projects (
  id           UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id   UUID        NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name         TEXT        NOT NULL,
  description  TEXT,
  status       TEXT        NOT NULL DEFAULT 'IN_PROGRESS',
  priority     TEXT        NOT NULL DEFAULT 'MEDIUM',
  progress     INT         NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  due_date     TIMESTAMPTZ,
  created_by   UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- SECTION 1: EXTEND EXISTING TABLES
-- (All safe: ADD COLUMN IF NOT EXISTS)
-- ============================================================

-- profiles — privacy, social, follow counts
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_public         BOOLEAN  DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS privacy_settings  JSONB    DEFAULT '{"hide_bio":false,"hide_skills":false,"hide_phone":false,"hide_companies":false}'::jsonb,
  ADD COLUMN IF NOT EXISTS social_links      JSONB    DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS followers_count   INT      DEFAULT 0,
  ADD COLUMN IF NOT EXISTS following_count   INT      DEFAULT 0;

-- companies — full profile
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS company_type       TEXT    DEFAULT 'OFFICE',
  ADD COLUMN IF NOT EXISTS email              TEXT,
  ADD COLUMN IF NOT EXISTS phone              TEXT,
  ADD COLUMN IF NOT EXISTS address            TEXT,
  ADD COLUMN IF NOT EXISTS city               TEXT,
  ADD COLUMN IF NOT EXISTS state              TEXT,
  ADD COLUMN IF NOT EXISTS country            TEXT,
  ADD COLUMN IF NOT EXISTS postal_code        TEXT,
  ADD COLUMN IF NOT EXISTS employee_count     INT     DEFAULT 0,
  ADD COLUMN IF NOT EXISTS social_links       JSONB   DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS is_verified        BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS verification_status TEXT   DEFAULT 'UNVERIFIED';

-- company_members — directory visibility
ALTER TABLE public.company_members
  ADD COLUMN IF NOT EXISTS directory_visible BOOLEAN DEFAULT TRUE;

-- tasks — project FK (nullable; app enforces selection), permissions, subtask parent
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS project_id    UUID  REFERENCES public.projects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS permissions   JSONB DEFAULT '{"can_create_subtasks":true,"can_edit_task":true,"can_reassign_task":false,"can_mark_complete":true,"can_invite_collaborators":false}'::jsonb,
  ADD COLUMN IF NOT EXISTS parent_task_id UUID REFERENCES public.tasks(id) ON DELETE CASCADE;

-- notifications — entity linking
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS related_entity_id UUID,
  ADD COLUMN IF NOT EXISTS entity_type        TEXT,
  ADD COLUMN IF NOT EXISTS meta               JSONB;

-- attendance — auto-close flag
ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS auto_closed BOOLEAN DEFAULT FALSE;

-- ============================================================
-- SECTION 2: NEW TABLES
-- ============================================================

-- company_verifications
CREATE TABLE IF NOT EXISTS public.company_verifications (
  id                           UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id                   UUID        NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  submitted_by                 UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  identity_holder_name         TEXT        NOT NULL,
  national_id_link             TEXT,
  aadhaar_number               TEXT,
  business_registration_number TEXT        NOT NULL,
  company_document_link        TEXT        NOT NULL,
  additional_notes             TEXT,
  status                       TEXT        NOT NULL DEFAULT 'PENDING',
  reviewed_by                  UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  rejection_reason             TEXT,
  reviewed_at                  TIMESTAMPTZ,
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- subtasks
CREATE TABLE IF NOT EXISTS public.subtasks (
  id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id     UUID        NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  company_id  UUID        NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  title       TEXT        NOT NULL,
  status      TEXT        NOT NULL DEFAULT 'TODO',
  assigned_to UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by  UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  due_date    TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- profile_connections (follow system)
CREATE TABLE IF NOT EXISTS public.profile_connections (
  id           UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  requester_id UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status       TEXT        NOT NULL DEFAULT 'PENDING',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_connection UNIQUE (requester_id, recipient_id)
);

-- ============================================================
-- SECTION 3: ENABLE RLS ON NEW TABLES
-- ============================================================

ALTER TABLE public.company_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subtasks              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_connections   ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- SECTION 4: INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_projects_company_id            ON public.projects(company_id);
CREATE INDEX IF NOT EXISTS idx_projects_status                ON public.projects(status);
CREATE INDEX IF NOT EXISTS idx_tasks_project_id               ON public.tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_parent_task_id           ON public.tasks(parent_task_id);
CREATE INDEX IF NOT EXISTS idx_subtasks_task_id               ON public.subtasks(task_id);
CREATE INDEX IF NOT EXISTS idx_subtasks_company_id            ON public.subtasks(company_id);
CREATE INDEX IF NOT EXISTS idx_profile_connections_requester  ON public.profile_connections(requester_id);
CREATE INDEX IF NOT EXISTS idx_profile_connections_recipient  ON public.profile_connections(recipient_id);
CREATE INDEX IF NOT EXISTS idx_profile_connections_status     ON public.profile_connections(status);
CREATE INDEX IF NOT EXISTS idx_company_verifications_company  ON public.company_verifications(company_id);
CREATE INDEX IF NOT EXISTS idx_company_verifications_status   ON public.company_verifications(status);
CREATE INDEX IF NOT EXISTS idx_notifications_entity           ON public.notifications(related_entity_id);
CREATE INDEX IF NOT EXISTS idx_notifications_type             ON public.notifications(type);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at       ON public.notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_date                ON public.attendance(date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_company_date        ON public.attendance(company_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_is_public             ON public.profiles(is_public);

-- ============================================================
-- SECTION 5: RLS POLICIES
-- ============================================================

-- ── projects ─────────────────────────────────────────────────

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='projects' AND policyname='members view projects') THEN
    EXECUTE 'CREATE POLICY "members view projects" ON public.projects FOR SELECT TO authenticated USING (company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = ''ACTIVE''))';
  END IF;
END $policy$;

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='projects' AND policyname='members create projects') THEN
    EXECUTE 'CREATE POLICY "members create projects" ON public.projects FOR INSERT TO authenticated WITH CHECK (company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = ''ACTIVE''))';
  END IF;
END $policy$;

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='projects' AND policyname='members update projects') THEN
    EXECUTE 'CREATE POLICY "members update projects" ON public.projects FOR UPDATE TO authenticated USING (company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = ''ACTIVE''))';
  END IF;
END $policy$;

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='projects' AND policyname='managers delete projects') THEN
    EXECUTE 'CREATE POLICY "managers delete projects" ON public.projects FOR DELETE TO authenticated USING (company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = ''ACTIVE'' AND role IN (''OWNER'',''ADMIN'',''MANAGER'')))';
  END IF;
END $policy$;

-- ── profile_connections ──────────────────────────────────────

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='profile_connections' AND policyname='follows viewable') THEN
    EXECUTE 'CREATE POLICY "follows viewable" ON public.profile_connections FOR SELECT TO authenticated USING (status = ''FOLLOWING'' OR requester_id = auth.uid() OR recipient_id = auth.uid())';
  END IF;
END $policy$;

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='profile_connections' AND policyname='users can follow') THEN
    EXECUTE 'CREATE POLICY "users can follow" ON public.profile_connections FOR INSERT TO authenticated WITH CHECK (requester_id = auth.uid())';
  END IF;
END $policy$;

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='profile_connections' AND policyname='users respond to requests') THEN
    EXECUTE 'CREATE POLICY "users respond to requests" ON public.profile_connections FOR UPDATE TO authenticated USING (recipient_id = auth.uid() OR requester_id = auth.uid())';
  END IF;
END $policy$;

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='profile_connections' AND policyname='users can unfollow') THEN
    EXECUTE 'CREATE POLICY "users can unfollow" ON public.profile_connections FOR DELETE TO authenticated USING (requester_id = auth.uid() OR recipient_id = auth.uid())';
  END IF;
END $policy$;

-- ── company_verifications ────────────────────────────────────

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='company_verifications' AND policyname='admins view verification') THEN
    EXECUTE 'CREATE POLICY "admins view verification" ON public.company_verifications FOR SELECT TO authenticated USING (company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = ''ACTIVE'' AND role IN (''OWNER'',''ADMIN'')) OR (SELECT system_role FROM public.profiles WHERE id = auth.uid()) = ''SUPER_ADMIN'')';
  END IF;
END $policy$;

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='company_verifications' AND policyname='admins submit verification') THEN
    EXECUTE 'CREATE POLICY "admins submit verification" ON public.company_verifications FOR INSERT TO authenticated WITH CHECK (company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = ''ACTIVE'' AND role IN (''OWNER'',''ADMIN'')))';
  END IF;
END $policy$;

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='company_verifications' AND policyname='superadmin reviews') THEN
    EXECUTE 'CREATE POLICY "superadmin reviews" ON public.company_verifications FOR UPDATE TO authenticated USING ((SELECT system_role FROM public.profiles WHERE id = auth.uid()) = ''SUPER_ADMIN'')';
  END IF;
END $policy$;

-- ── subtasks ─────────────────────────────────────────────────

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='subtasks' AND policyname='members view subtasks') THEN
    EXECUTE 'CREATE POLICY "members view subtasks" ON public.subtasks FOR SELECT TO authenticated USING (company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = ''ACTIVE''))';
  END IF;
END $policy$;

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='subtasks' AND policyname='members create subtasks') THEN
    EXECUTE 'CREATE POLICY "members create subtasks" ON public.subtasks FOR INSERT TO authenticated WITH CHECK (company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = ''ACTIVE''))';
  END IF;
END $policy$;

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='subtasks' AND policyname='members update subtasks') THEN
    EXECUTE 'CREATE POLICY "members update subtasks" ON public.subtasks FOR UPDATE TO authenticated USING (company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = ''ACTIVE''))';
  END IF;
END $policy$;

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='subtasks' AND policyname='members delete subtasks') THEN
    EXECUTE 'CREATE POLICY "members delete subtasks" ON public.subtasks FOR DELETE TO authenticated USING (company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = ''ACTIVE''))';
  END IF;
END $policy$;

-- ── notifications ─────────────────────────────────────────────

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='notifications' AND policyname='system inserts notifications') THEN
    EXECUTE 'CREATE POLICY "system inserts notifications" ON public.notifications FOR INSERT TO authenticated WITH CHECK (true)';
  END IF;
END $policy$;

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='notifications' AND policyname='users update own notifications') THEN
    EXECUTE 'CREATE POLICY "users update own notifications" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid())';
  END IF;
END $policy$;

-- ── companies ─────────────────────────────────────────────────

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='companies' AND policyname='owners delete company') THEN
    EXECUTE 'CREATE POLICY "owners delete company" ON public.companies FOR DELETE TO authenticated USING (auth.uid() = owner_id)';
  END IF;
END $policy$;

-- ============================================================
-- SECTION 6: FUNCTIONS & TRIGGERS
-- ============================================================

-- Auto-recalculate project progress when a task status changes
CREATE OR REPLACE FUNCTION public.update_project_progress()
RETURNS TRIGGER AS $$
DECLARE
  v_project_id  UUID;
  v_total       INT;
  v_completed   INT;
BEGIN
  v_project_id := COALESCE(NEW.project_id, OLD.project_id);
  IF v_project_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = NEW.status AND OLD.project_id IS NOT DISTINCT FROM NEW.project_id THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'COMPLETED')
  INTO v_total, v_completed
  FROM public.tasks
  WHERE project_id = v_project_id;

  UPDATE public.projects
  SET
    progress   = CASE WHEN v_total > 0 THEN ROUND((v_completed::NUMERIC / v_total) * 100) ELSE 0 END,
    updated_at = NOW()
  WHERE id = v_project_id;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_project_progress ON public.tasks;
CREATE TRIGGER trg_project_progress
  AFTER INSERT OR UPDATE OF status, project_id OR DELETE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.update_project_progress();

-- Auto-update follower/following counts
CREATE OR REPLACE FUNCTION public.update_follow_counts()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status IN ('FOLLOWING', 'ACCEPTED') THEN
    UPDATE public.profiles SET following_count = following_count + 1 WHERE id = NEW.requester_id;
    UPDATE public.profiles SET followers_count = followers_count + 1 WHERE id = NEW.recipient_id;
  ELSIF TG_OP = 'UPDATE' AND OLD.status = 'PENDING' AND NEW.status = 'ACCEPTED' THEN
    UPDATE public.profiles SET following_count = following_count + 1 WHERE id = NEW.requester_id;
    UPDATE public.profiles SET followers_count = followers_count + 1 WHERE id = NEW.recipient_id;
  ELSIF TG_OP = 'DELETE' AND OLD.status IN ('FOLLOWING', 'ACCEPTED') THEN
    UPDATE public.profiles SET following_count = GREATEST(following_count - 1, 0) WHERE id = OLD.requester_id;
    UPDATE public.profiles SET followers_count = GREATEST(followers_count - 1, 0) WHERE id = OLD.recipient_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_follow_counts ON public.profile_connections;
CREATE TRIGGER trg_follow_counts
  AFTER INSERT OR UPDATE OR DELETE ON public.profile_connections
  FOR EACH ROW EXECUTE FUNCTION public.update_follow_counts();

-- Sync company verification status to companies table
CREATE OR REPLACE FUNCTION public.sync_company_verification_status()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'APPROVED' THEN
    UPDATE public.companies SET is_verified = TRUE,  verification_status = 'VERIFIED',  updated_at = NOW() WHERE id = NEW.company_id;
  ELSIF NEW.status = 'REJECTED' THEN
    UPDATE public.companies SET is_verified = FALSE, verification_status = 'REJECTED',  updated_at = NOW() WHERE id = NEW.company_id;
  ELSIF NEW.status = 'PENDING' THEN
    UPDATE public.companies SET                      verification_status = 'PENDING',   updated_at = NOW() WHERE id = NEW.company_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_sync_verification ON public.company_verifications;
CREATE TRIGGER trg_sync_verification
  AFTER INSERT OR UPDATE OF status ON public.company_verifications
  FOR EACH ROW EXECUTE FUNCTION public.sync_company_verification_status();

-- ============================================================
-- SECTION 7: GLOBAL USER SEARCH FUNCTION
-- ============================================================

CREATE OR REPLACE FUNCTION public.search_users_global(
  search_query       TEXT,
  requesting_user_id UUID
)
RETURNS TABLE (
  id               UUID,
  name             TEXT,
  username         TEXT,
  bio              TEXT,
  avatar_url       TEXT,
  is_public        BOOLEAN,
  followers_count  INT,
  following_count  INT,
  connection_status TEXT
)
LANGUAGE sql SECURITY DEFINER
AS $$
  SELECT
    p.id,
    p.name,
    p.username,
    CASE WHEN p.is_public OR p.id = requesting_user_id THEN p.bio ELSE NULL END AS bio,
    p.avatar_url,
    p.is_public,
    p.followers_count,
    p.following_count,
    COALESCE(pc.status, 'NONE') AS connection_status
  FROM public.profiles p
  LEFT JOIN public.profile_connections pc
    ON pc.requester_id = requesting_user_id AND pc.recipient_id = p.id
  WHERE p.id != requesting_user_id
    AND (
      p.name     ILIKE '%' || search_query || '%'
      OR p.username ILIKE '%' || search_query || '%'
    )
  ORDER BY
    CASE WHEN p.username ILIKE search_query || '%' THEN 0 ELSE 1 END,
    p.name
  LIMIT 20;
$$;

-- ============================================================
-- DONE — WorkSphere V2 schema is ready
-- ============================================================
