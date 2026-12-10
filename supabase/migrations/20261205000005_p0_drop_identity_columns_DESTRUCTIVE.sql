-- ============================================================
-- Phase 0 / 05: Drop identity columns  (DESTRUCTIVE, irreversible)
-- STATUS: PROPOSED. Not applied.
-- REQUIRES SEPARATE EXPLICIT APPROVAL (sequence step 12),
-- independent of the approval for migration 04.
-- Apply last, once no deployed code writes these columns.
-- Existing backups keep the old values until they age out.
-- ============================================================
begin;

alter table public.company_verifications
  drop column if exists aadhaar_number,
  drop column if exists national_id_link;

commit;
