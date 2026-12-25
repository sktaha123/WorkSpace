-- ============================================================
-- Phase 14 / 34: company level
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   companies.level           SIMPLE hides the screens a small team does not need, TEAM shows everything
--   companies.extra_features  screens a SIMPLE company turned on anyway
--   companies.workplace       where the company works, null when it was never asked
--
-- Existing rows: every company becomes TEAM, which is what it has today (docs/company-levels.md).
-- Apply before deploying the server that uses it.
--
-- Rollback:
--   alter table public.companies drop column level, drop column extra_features, drop column workplace;
-- ============================================================
begin;

alter table public.companies
  add column level          text   not null default 'TEAM' constraint companies_level_check check (level in ('SIMPLE', 'TEAM')),
  add column extra_features text[] not null default '{}'
    constraint companies_extra_features_check check (extra_features <@ array['PROJECTS', 'DEPARTMENTS', 'GOALS', 'REPORTS']),
  add column workplace      text   constraint companies_workplace_check check (workplace in ('CUSTOMER_SITES', 'OFFICE', 'SHOP', 'FACTORY'));

commit;
