-- ============================================================
-- Phase 0 / 04: Irreversible data cleanup
-- STATUS: PROPOSED. Not applied.
-- REQUIRES SEPARATE EXPLICIT APPROVAL (sequence step 11).
-- Apply after the Phase 0 code is deployed and migration 03 ran.
-- Audit counts (2026-12-05): 1 verification row with Aadhaar,
-- 2 direct chats. Re-run the identification queries in
-- docs/phase-0-plan.md section 7 immediately before applying.
-- The reversible items (expired invitations, APPROVED -> VERIFIED)
-- moved to migration 03.
-- ============================================================
begin;

-- D1. Erase collected identity numbers and ID document links.
update public.company_verifications
   set aadhaar_number = null, national_id_link = null
 where aadhaar_number is not null or national_id_link is not null;

-- D2. Delete legacy direct chats (their participants cannot be
--     determined). Messages in them are removed by cascade.
delete from public.chats where type = 'DIRECT' and initiator_user_id is null;

commit;
