-- Phase 6 (Security hardening, SRS 5.3): general auth-endpoint rate limiter
-- (lib/rate-limit.ts), additive, no changes to any existing table/column.
--
-- Same "no live Postgres, no `prisma migrate dev` baseline yet" caveat
-- recorded in every prior migration file in this directory — apply with
-- `prisma migrate deploy` against a real DATABASE_URL before first use.

CREATE TABLE "AuthRateLimitLog" (
    "id" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthRateLimitLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuthRateLimitLog_bucket_createdAt_idx" ON "AuthRateLimitLog"("bucket", "createdAt");
