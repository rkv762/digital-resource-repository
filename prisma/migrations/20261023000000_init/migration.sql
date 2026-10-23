-- Baseline migration for the complete Digital Resource Repository schema.
-- Generated via: npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script
-- This was the first schema change ever applied against a live Postgres —
-- the three migrations that follow it (20261023120000/130000/140000) were
-- written by earlier build phases with no live DB to apply against; their
-- IF NOT EXISTS / CREATE OR REPLACE guards make them safe no-ops once this
-- baseline has already created everything they reference.

-- CreateEnum
CREATE TYPE "LoginType" AS ENUM ('MEMBER', 'ADMIN', 'REVIEWER', 'APPROVER');

-- CreateEnum
CREATE TYPE "AccessTier" AS ENUM ('PUBLIC', 'RESTRICTED');

-- CreateEnum
CREATE TYPE "WorkflowState" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'PENDING_APPROVAL', 'APPROVED', 'PUBLISHED', 'RETURNED', 'REJECTED', 'RETIRED');

-- CreateEnum
CREATE TYPE "ModuleKey" AS ENUM ('RESEARCH_STUDY_REPORTS', 'BEST_PRACTICES', 'CASE_STUDIES', 'TRAINING_MATERIAL', 'EXPERTS', 'GO_TO_DISCOM_PARTNER', 'TECH_GALLERY');

-- CreateEnum
CREATE TYPE "FunctionalGroup" AS ENUM ('ASSET_OPERATIONS', 'NETWORK_OPERATIONS', 'SYSTEM_OPERATIONS', 'BUSINESS_OPERATIONS', 'CUSTOMER_EXPERIENCE', 'CYBERSECURITY');

-- CreateEnum
CREATE TYPE "FileFormatGroup" AS ENUM ('DOCUMENT', 'IMAGE', 'MEDIA');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL', 'IN_PORTAL');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- CreateEnum
CREATE TYPE "PublicTeaser" AS ENUM ('UNSET', 'YES', 'NO');

-- CreateTable
CREATE TABLE "Organisation" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "officialEmailDomain" TEXT NOT NULL,
    "isDiscom" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "registeredAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organisation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "loginType" "LoginType" NOT NULL,
    "userId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "organisationId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "isAlternateFor" TEXT,
    "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
    "mfaSecret" TEXT,
    "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "passwordUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alternateNotificationEmail" TEXT,
    "notifyPerItem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "userAgent" TEXT,
    "ipAddress" TEXT,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecognisedDiscom" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "officialEmailDomain" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecognisedDiscom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MfaChallenge" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'LOGIN',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MfaChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subcategory" (
    "id" TEXT NOT NULL,
    "module" "ModuleKey" NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subcategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentItem" (
    "id" TEXT NOT NULL,
    "module" "ModuleKey" NOT NULL,
    "subcategoryId" TEXT,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "functionalGroup" "FunctionalGroup",
    "accessTier" "AccessTier" NOT NULL,
    "jurisdictionOrDiscom" TEXT,
    "publicTeaser" "PublicTeaser" NOT NULL DEFAULT 'UNSET',
    "sourceOrganisationId" TEXT,
    "sourceOrganisationName" TEXT NOT NULL,
    "yearOfOriginalPublication" INTEGER NOT NULL,
    "datePosted" TIMESTAMP(3),
    "isExternalLink" BOOLEAN NOT NULL DEFAULT false,
    "externalUrl" TEXT,
    "externalLinkLastCheckedAt" TIMESTAMP(3),
    "externalLinkBroken" BOOLEAN NOT NULL DEFAULT false,
    "rightsDeclaration" BOOLEAN NOT NULL DEFAULT false,
    "ownerId" TEXT,
    "designatedReviewerId" TEXT,
    "designatedApproverId" TEXT,
    "submittedById" TEXT NOT NULL,
    "organisationId" TEXT,
    "state" "WorkflowState" NOT NULL DEFAULT 'DRAFT',
    "aidaEndorsed" BOOLEAN NOT NULL DEFAULT false,
    "aidaEndorsedCandidate" BOOLEAN NOT NULL DEFAULT false,
    "nextReviewDate" TIMESTAMP(3),
    "nextReviewDateCountersigned" BOOLEAN NOT NULL DEFAULT false,
    "downloadCount" INTEGER NOT NULL DEFAULT 0,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "searchText" TEXT,
    "searchVector" tsvector,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "retiredAt" TIMESTAMP(3),

    CONSTRAINT "ContentItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentFile" (
    "id" TEXT NOT NULL,
    "contentItemId" TEXT,
    "techListingId" TEXT,
    "formatGroup" "FileFormatGroup" NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "checksumSha256" TEXT,
    "scanStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "scannedAt" TIMESTAMP(3),
    "uploadId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowEvent" (
    "id" TEXT NOT NULL,
    "contentItemId" TEXT,
    "expertProfileId" TEXT,
    "techListingId" TEXT,
    "discomWorkListingId" TEXT,
    "fromState" TEXT NOT NULL,
    "toState" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "comment" TEXT,
    "isRecusal" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkflowEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemFeedback" (
    "id" TEXT NOT NULL,
    "contentItemId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "useful" BOOLEAN NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ItemFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpertProfile" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "presentOrganisation" TEXT NOT NULL,
    "isDiscomOrganisation" BOOLEAN NOT NULL DEFAULT false,
    "yearsOfExperience" INTEGER NOT NULL,
    "email" TEXT NOT NULL,
    "areasOfExpertise" TEXT[],
    "supportingCredentials" TEXT,
    "consentFields" TEXT[],
    "consentRecordedAt" TIMESTAMP(3),
    "consentWithdrawnAt" TIMESTAMP(3),
    "consentWithdrawalDeletionDueAt" TIMESTAMP(3),
    "piiDeletedAt" TIMESTAMP(3),
    "state" "WorkflowState" NOT NULL DEFAULT 'DRAFT',
    "underUpdate" BOOLEAN NOT NULL DEFAULT false,
    "designatedReviewerId" TEXT,
    "designatedApproverId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpertProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiscomWorkListing" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "areaOfWork" TEXT NOT NULL,
    "workTitle" TEXT NOT NULL,
    "pointOfContactEmail" TEXT NOT NULL,
    "state" "WorkflowState" NOT NULL DEFAULT 'DRAFT',
    "designatedReviewerId" TEXT,
    "designatedApproverId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiscomWorkListing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemberWebsiteLink" (
    "id" TEXT NOT NULL,
    "organisationName" TEXT NOT NULL,
    "websiteUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MemberWebsiteLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TechnologyListing" (
    "id" TEXT NOT NULL,
    "solutionName" TEXT NOT NULL,
    "providerOrganisation" TEXT NOT NULL,
    "subjectArea" TEXT NOT NULL,
    "profileText" TEXT NOT NULL,
    "fieldDeploymentEvidence" TEXT,
    "technicalValidationSummary" TEXT,
    "feeTerms" TEXT,
    "financialInterestDeclaredByReviewer" BOOLEAN NOT NULL DEFAULT false,
    "financialInterestDeclaredByApprover" BOOLEAN NOT NULL DEFAULT false,
    "state" "WorkflowState" NOT NULL DEFAULT 'DRAFT',
    "designatedReviewerId" TEXT,
    "designatedApproverId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "TechnologyListing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InternalDocument" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InternalDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" JSONB,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "readAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT,
    "result" TEXT NOT NULL,
    "sessionId" TEXT,
    "ipAddress" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SearchQueryLog" (
    "id" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "resultCount" INTEGER NOT NULL,
    "isAnonymous" BOOLEAN NOT NULL DEFAULT true,
    "userId" TEXT,
    "module" "ModuleKey",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchQueryLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManualKpiEntry" (
    "id" TEXT NOT NULL,
    "kpiName" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "unit" TEXT,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "enteredById" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManualKpiEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnonymousDownloadLog" (
    "id" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "contentItemId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnonymousDownloadLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthRateLimitLog" (
    "id" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthRateLimitLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SearchSynonym" (
    "id" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "synonyms" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SearchSynonym_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemConfig" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemConfig_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organisation_name_key" ON "Organisation"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Organisation_officialEmailDomain_key" ON "Organisation"("officialEmailDomain");

-- CreateIndex
CREATE INDEX "Organisation_officialEmailDomain_idx" ON "Organisation"("officialEmailDomain");

-- CreateIndex
CREATE UNIQUE INDEX "User_userId_key" ON "User"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "User_organisationId_key" ON "User"("organisationId");

-- CreateIndex
CREATE INDEX "User_loginType_idx" ON "User"("loginType");

-- CreateIndex
CREATE INDEX "User_organisationId_idx" ON "User"("organisationId");

-- CreateIndex
CREATE INDEX "Session_userId_revokedAt_idx" ON "Session"("userId", "revokedAt");

-- CreateIndex
CREATE UNIQUE INDEX "RecognisedDiscom_name_key" ON "RecognisedDiscom"("name");

-- CreateIndex
CREATE UNIQUE INDEX "RecognisedDiscom_officialEmailDomain_key" ON "RecognisedDiscom"("officialEmailDomain");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordResetToken_userId_idx" ON "PasswordResetToken"("userId");

-- CreateIndex
CREATE INDEX "MfaChallenge_userId_purpose_idx" ON "MfaChallenge"("userId", "purpose");

-- CreateIndex
CREATE UNIQUE INDEX "Subcategory_module_name_key" ON "Subcategory"("module", "name");

-- CreateIndex
CREATE INDEX "ContentItem_module_state_idx" ON "ContentItem"("module", "state");

-- CreateIndex
CREATE INDEX "ContentItem_accessTier_idx" ON "ContentItem"("accessTier");

-- CreateIndex
CREATE INDEX "ContentItem_nextReviewDate_idx" ON "ContentItem"("nextReviewDate");

-- CreateIndex
CREATE INDEX "WorkflowEvent_contentItemId_idx" ON "WorkflowEvent"("contentItemId");

-- CreateIndex
CREATE INDEX "WorkflowEvent_createdAt_idx" ON "WorkflowEvent"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ItemFeedback_contentItemId_userId_key" ON "ItemFeedback"("contentItemId", "userId");

-- CreateIndex
CREATE INDEX "ExpertProfile_state_idx" ON "ExpertProfile"("state");

-- CreateIndex
CREATE UNIQUE INDEX "MemberWebsiteLink_organisationName_key" ON "MemberWebsiteLink"("organisationName");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_idx" ON "Notification"("userId", "readAt");

-- CreateIndex
CREATE INDEX "AuditEvent_createdAt_idx" ON "AuditEvent"("createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_targetType_targetId_idx" ON "AuditEvent"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "SearchQueryLog_createdAt_idx" ON "SearchQueryLog"("createdAt");

-- CreateIndex
CREATE INDEX "SearchQueryLog_resultCount_idx" ON "SearchQueryLog"("resultCount");

-- CreateIndex
CREATE INDEX "AnonymousDownloadLog_ipAddress_createdAt_idx" ON "AnonymousDownloadLog"("ipAddress", "createdAt");

-- CreateIndex
CREATE INDEX "AuthRateLimitLog_bucket_createdAt_idx" ON "AuthRateLimitLog"("bucket", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SearchSynonym_term_key" ON "SearchSynonym"("term");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentItem" ADD CONSTRAINT "ContentItem_subcategoryId_fkey" FOREIGN KEY ("subcategoryId") REFERENCES "Subcategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentItem" ADD CONSTRAINT "ContentItem_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentItem" ADD CONSTRAINT "ContentItem_designatedReviewerId_fkey" FOREIGN KEY ("designatedReviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentItem" ADD CONSTRAINT "ContentItem_designatedApproverId_fkey" FOREIGN KEY ("designatedApproverId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentItem" ADD CONSTRAINT "ContentItem_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentItem" ADD CONSTRAINT "ContentItem_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentFile" ADD CONSTRAINT "ContentFile_contentItemId_fkey" FOREIGN KEY ("contentItemId") REFERENCES "ContentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentFile" ADD CONSTRAINT "ContentFile_techListingId_fkey" FOREIGN KEY ("techListingId") REFERENCES "TechnologyListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowEvent" ADD CONSTRAINT "WorkflowEvent_contentItemId_fkey" FOREIGN KEY ("contentItemId") REFERENCES "ContentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowEvent" ADD CONSTRAINT "WorkflowEvent_expertProfileId_fkey" FOREIGN KEY ("expertProfileId") REFERENCES "ExpertProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowEvent" ADD CONSTRAINT "WorkflowEvent_techListingId_fkey" FOREIGN KEY ("techListingId") REFERENCES "TechnologyListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowEvent" ADD CONSTRAINT "WorkflowEvent_discomWorkListingId_fkey" FOREIGN KEY ("discomWorkListingId") REFERENCES "DiscomWorkListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowEvent" ADD CONSTRAINT "WorkflowEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemFeedback" ADD CONSTRAINT "ItemFeedback_contentItemId_fkey" FOREIGN KEY ("contentItemId") REFERENCES "ContentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemFeedback" ADD CONSTRAINT "ItemFeedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscomWorkListing" ADD CONSTRAINT "DiscomWorkListing_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

