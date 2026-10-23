import type { FileFormatGroup, FunctionalGroup } from '@prisma/client';
import { prisma } from './prisma';
import { DEFAULT_FILE_LIMITS_BYTES } from './file-validation';

// FR-3.5/FR-3.10: Admin-configurable limits/lists stored in SystemConfig so
// they change without a redeploy. Functional Group itself stays a fixed
// Prisma enum (changing it needs a migration); what Admin controls here is
// *which* of the fixed values are currently offered to submitters — see
// docs/implementation-status.md for why this tradeoff was made instead of
// making FunctionalGroup a free-text table like Subcategory.

const FILE_LIMITS_KEY = 'content.fileLimits';
const OFFERED_FUNCTIONAL_GROUPS_KEY = 'content.offeredFunctionalGroups';

const ALL_FUNCTIONAL_GROUPS: FunctionalGroup[] = [
  'ASSET_OPERATIONS',
  'NETWORK_OPERATIONS',
  'SYSTEM_OPERATIONS',
  'BUSINESS_OPERATIONS',
  'CUSTOMER_EXPERIENCE',
  'CYBERSECURITY',
];

export async function getFileLimitsBytes(): Promise<Record<FileFormatGroup, number>> {
  const row = await prisma.systemConfig.findUnique({ where: { key: FILE_LIMITS_KEY } });
  const override = (row?.value as Partial<Record<FileFormatGroup, number>>) ?? {};
  return { ...DEFAULT_FILE_LIMITS_BYTES, ...override };
}

export async function setFileLimitsBytes(limits: Partial<Record<FileFormatGroup, number>>) {
  await prisma.systemConfig.upsert({
    where: { key: FILE_LIMITS_KEY },
    create: { key: FILE_LIMITS_KEY, value: limits },
    update: { value: limits },
  });
}

export async function getOfferedFunctionalGroups(): Promise<FunctionalGroup[]> {
  const row = await prisma.systemConfig.findUnique({ where: { key: OFFERED_FUNCTIONAL_GROUPS_KEY } });
  const value = row?.value as FunctionalGroup[] | undefined;
  return value && value.length > 0 ? value : ALL_FUNCTIONAL_GROUPS;
}

export async function setOfferedFunctionalGroups(groups: FunctionalGroup[]) {
  await prisma.systemConfig.upsert({
    where: { key: OFFERED_FUNCTIONAL_GROUPS_KEY },
    create: { key: OFFERED_FUNCTIONAL_GROUPS_KEY, value: groups },
    update: { value: groups },
  });
}

export { ALL_FUNCTIONAL_GROUPS };

// ---------------------------------------------------------------------------
// FR-7.8 / FR-9.4: Admin/ITPED-configurable guidance text, not hard-coded.
//
// Both are deliberately *guidance* shown to the human decision-maker (Admin
// entering a Gallery listing; Reviewer/Approver deciding AIDA Endorsed
// status) rather than a hard validation rule the System enforces, because
// the SRS says AIDA will revise these criteria over time and a rigid
// pass/fail check baked into the submission form would need a redeploy every
// time the criteria changed — exactly what SystemConfig exists to avoid. The
// actual accept/reject judgement stays a human one, same as every other
// qualitative review step in this workflow.
// ---------------------------------------------------------------------------

const GALLERY_QUALIFYING_CRITERIA_KEY = 'gallery.qualifyingCriteria';
const AIDA_ENDORSED_CRITERIA_KEY = 'aida.endorsedCriteria';

export async function getGalleryQualifyingCriteria(): Promise<string> {
  const row = await prisma.systemConfig.findUnique({ where: { key: GALLERY_QUALIFYING_CRITERIA_KEY } });
  return (row?.value as string | undefined) ?? '';
}

export async function setGalleryQualifyingCriteria(text: string): Promise<void> {
  await prisma.systemConfig.upsert({
    where: { key: GALLERY_QUALIFYING_CRITERIA_KEY },
    create: { key: GALLERY_QUALIFYING_CRITERIA_KEY, value: text },
    update: { value: text },
  });
}

// ---------------------------------------------------------------------------
// FR-13.7: anonymous-download rate limit, Admin-configurable without redeploy.
// ---------------------------------------------------------------------------

const ANONYMOUS_DOWNLOAD_LIMIT_KEY = 'anonymous.downloadLimitPerHour';
const DEFAULT_ANONYMOUS_DOWNLOAD_LIMIT = 50;

export async function getAnonymousDownloadLimitPerHour(): Promise<number> {
  const row = await prisma.systemConfig.findUnique({ where: { key: ANONYMOUS_DOWNLOAD_LIMIT_KEY } });
  const value = row?.value as number | undefined;
  return typeof value === 'number' && value > 0 ? value : DEFAULT_ANONYMOUS_DOWNLOAD_LIMIT;
}

export async function setAnonymousDownloadLimitPerHour(limit: number): Promise<void> {
  await prisma.systemConfig.upsert({
    where: { key: ANONYMOUS_DOWNLOAD_LIMIT_KEY },
    create: { key: ANONYMOUS_DOWNLOAD_LIMIT_KEY, value: limit },
    update: { value: limit },
  });
}

export async function getAidaEndorsedCriteria(): Promise<string> {
  const row = await prisma.systemConfig.findUnique({ where: { key: AIDA_ENDORSED_CRITERIA_KEY } });
  return (row?.value as string | undefined) ?? '';
}

export async function setAidaEndorsedCriteria(text: string): Promise<void> {
  await prisma.systemConfig.upsert({
    where: { key: AIDA_ENDORSED_CRITERIA_KEY },
    create: { key: AIDA_ENDORSED_CRITERIA_KEY, value: text },
    update: { value: text },
  });
}
