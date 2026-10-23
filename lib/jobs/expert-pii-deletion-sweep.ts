import { prisma } from '../prisma';
import { buildPiiTombstonePatch } from '../pii-deletion';

// FR-8.3: "personal data deleted within 2 working days [of consent
// withdrawal] unless needed for audit trail." The deadline itself
// (ExpertProfile.consentWithdrawalDeletionDueAt) is set synchronously at
// withdrawal time (app/api/experts/[id]/consent-withdraw/route.ts) and is
// the durable source of truth — this daily sweep just tombstones every
// profile whose deadline has passed, rather than relying on a single
// delayed BullMQ job (worker/jobs/expert-pii-deletion.ts, now removed) that
// could be lost if the queue/worker was ever down. A daily sweep is at
// least as reliable and needs no separate always-on process or Redis.
export async function runExpertPiiDeletionSweep() {
  const due = await prisma.expertProfile.findMany({
    where: {
      consentWithdrawnAt: { not: null },
      consentWithdrawalDeletionDueAt: { lte: new Date() },
      piiDeletedAt: null,
    },
  });

  let deleted = 0;
  for (const profile of due) {
    // Re-check the same guards the old worker job applied: if consent was
    // re-granted (consentWithdrawnAt cleared) before this sweep ran, or the
    // row was already tombstoned by an earlier sweep, skip it.
    if (!profile.consentWithdrawnAt || profile.piiDeletedAt) continue;
    await prisma.expertProfile.update({ where: { id: profile.id }, data: buildPiiTombstonePatch() });
    deleted += 1;
  }

  return { deleted };
}
