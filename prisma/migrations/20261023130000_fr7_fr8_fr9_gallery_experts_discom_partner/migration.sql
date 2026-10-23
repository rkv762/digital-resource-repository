-- FR-7 (Technology Demonstration Gallery), FR-8 (Experts / Go-To Discom
-- Partner), FR-9 (AIDA Endorsed Designation) — Phase 4 additive schema
-- changes.
--
-- Same note as the Phase 3 migration: this sandbox has never run `prisma
-- migrate dev` against a live Postgres, so there is no `_prisma_migrations`
-- baseline yet. When one exists, fold this into a fresh
-- `prisma migrate dev --create-only` diff instead of applying verbatim.

-- ---------------------------------------------------------------------------
-- TechnologyListing: FR-7.3/FR-7.7 — same Admin->Reviewer->Approver workflow
-- as FR-4, with designated-actor assignment tracked the same way ContentItem
-- does it.
-- ---------------------------------------------------------------------------
ALTER TABLE "TechnologyListing" ADD COLUMN IF NOT EXISTS "designatedReviewerId" TEXT;
ALTER TABLE "TechnologyListing" ADD COLUMN IF NOT EXISTS "designatedApproverId" TEXT;

-- ---------------------------------------------------------------------------
-- ExpertProfile: FR-8.3 consent-withdrawal scheduled PII deletion, FR-8.4
-- designated-actor assignment.
-- ---------------------------------------------------------------------------
ALTER TABLE "ExpertProfile" ADD COLUMN IF NOT EXISTS "consentWithdrawalDeletionDueAt" TIMESTAMP(3);
ALTER TABLE "ExpertProfile" ADD COLUMN IF NOT EXISTS "piiDeletedAt" TIMESTAMP(3);
ALTER TABLE "ExpertProfile" ADD COLUMN IF NOT EXISTS "designatedReviewerId" TEXT;
ALTER TABLE "ExpertProfile" ADD COLUMN IF NOT EXISTS "designatedApproverId" TEXT;

-- ---------------------------------------------------------------------------
-- DiscomWorkListing: FR-8.10 designated-actor assignment.
-- ---------------------------------------------------------------------------
ALTER TABLE "DiscomWorkListing" ADD COLUMN IF NOT EXISTS "designatedReviewerId" TEXT;
ALTER TABLE "DiscomWorkListing" ADD COLUMN IF NOT EXISTS "designatedApproverId" TEXT;
