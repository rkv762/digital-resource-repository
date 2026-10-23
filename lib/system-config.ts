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
