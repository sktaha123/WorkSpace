-- 1. Extend tasks table with new columns (safe: ADD COLUMN IF NOT EXISTS)
ALTER TABLE public.tasks 
  ADD COLUMN IF NOT EXISTS effort_points INTEGER DEFAULT 1 CHECK (effort_points >= 1 AND effort_points <= 5),
  ADD COLUMN IF NOT EXISTS due_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejection_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_late BOOLEAN DEFAULT FALSE;

-- Normalize existing priority values to lowercase
-- (We keep priority as TEXT — no ENUM cast needed; app validates values)
UPDATE public.tasks SET priority = 'medium' WHERE priority IS NULL OR LOWER(priority) NOT IN ('low', 'medium', 'high', 'urgent');
UPDATE public.tasks SET priority = LOWER(priority) WHERE priority != LOWER(priority);

-- 2. Create proof_of_work table
CREATE TABLE IF NOT EXISTS public.proof_of_work (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  image_urls TEXT[] DEFAULT '{}',
  document_links TEXT[] DEFAULT '{}',
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Create task_rejections table
CREATE TABLE IF NOT EXISTS public.task_rejections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  rejected_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS & Policies
ALTER TABLE public.proof_of_work ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_rejections ENABLE ROW LEVEL SECURITY;

-- proof_of_work Policies
DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='proof_of_work' AND policyname='Members view proof of work') THEN
    CREATE POLICY "Members view proof of work" ON public.proof_of_work FOR SELECT TO authenticated USING (
      task_id IN (SELECT id FROM public.tasks WHERE company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ACTIVE'))
    );
  END IF;
END $policy$;

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='proof_of_work' AND policyname='Assigned user can insert proof of work') THEN
    CREATE POLICY "Assigned user can insert proof of work" ON public.proof_of_work FOR INSERT TO authenticated WITH CHECK (
      task_id IN (SELECT id FROM public.tasks WHERE assigned_to = auth.uid())
    );
  END IF;
END $policy$;

-- task_rejections Policies
DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='task_rejections' AND policyname='Members view task rejections') THEN
    CREATE POLICY "Members view task rejections" ON public.task_rejections FOR SELECT TO authenticated USING (
      task_id IN (SELECT id FROM public.tasks WHERE company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ACTIVE'))
    );
  END IF;
END $policy$;

DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='task_rejections' AND policyname='Admins and Managers can log rejections') THEN
    CREATE POLICY "Admins and Managers can log rejections" ON public.task_rejections FOR INSERT TO authenticated WITH CHECK (
      task_id IN (
        SELECT id FROM public.tasks WHERE company_id IN (
          SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ACTIVE' AND role IN ('OWNER', 'ADMIN', 'MANAGER')
        )
      )
    );
  END IF;
END $policy$;

-- 4. High-Performance Dashboard Indices
CREATE INDEX IF NOT EXISTS idx_tasks_perf_metrics ON public.tasks(company_id, status, created_at, reviewed_at);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON public.tasks(assigned_to);
CREATE INDEX IF NOT EXISTS idx_proof_of_work_task_id ON public.proof_of_work(task_id);
CREATE INDEX IF NOT EXISTS idx_task_rejections_task_id ON public.task_rejections(task_id);
