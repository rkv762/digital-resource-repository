-- Phase 6 (Security hardening, SRS 5.3): general auth-endpoint rate limiter
-- (lib/rate-limit.ts), additive, no changes to any existing table/column.
--
-- Guarded with IF NOT EXISTS: a baseline migration (20261023000000_init,
-- generated from the final schema.prisma once a live Postgres was first
-- available) now creates this table too, so this migration is a safe no-op
-- when applied after it.

CREATE TABLE IF NOT EXISTS "AuthRateLimitLog" (
    "id" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthRateLimitLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AuthRateLimitLog_bucket_createdAt_idx" ON "AuthRateLimitLog"("bucket", "createdAt");
