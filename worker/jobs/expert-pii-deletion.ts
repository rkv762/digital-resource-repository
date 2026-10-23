import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { prisma } from '../../lib/prisma';
import { buildPiiTombstonePatch } from '../../lib/pii-deletion';

// FR-8.3: "personal data deleted within 2 working days [of consent
// withdrawal] unless needed for audit trail." Delayed (not repeatable)
// BullMQ job, one per withdrawal, scheduled by
// app/api/experts/[id]/consent-withdraw/route.ts with a `delay` computed via
// lib/pii-deletion.ts#expertPiiDeletionDeadline. Never exercised against a
// live Redis in this sandbox — same caveat as every other worker job in
// this codebase.

const QUEUE_NAME = 'expert-pii-deletion';

function connection() {
  return new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', { maxRetriesPerRequest: null });
}

export function createExpertPiiDeletionQueue() {
  return new Queue(QUEUE_NAME, { connection: connection() });
}

export function createExpertPiiDeletionWorker() {
  return new Worker(
    QUEUE_NAME,
    async (job) => {
      const { expertProfileId } = job.data as { expertProfileId: string };
      const profile = await prisma.expertProfile.findUnique({ where: { id: expertProfileId } });
      if (!profile) return { skipped: 'not-found' };
      // If consent was somehow re-granted before the deadline fired, do not
      // delete — the withdrawal that scheduled this job no longer applies.
      if (!profile.consentWithdrawnAt) return { skipped: 're-consented' };
      if (profile.piiDeletedAt) return { skipped: 'already-deleted' };

      // FR-8.3's audit-trail carve-out: null the PII fields on the row
      // (name/email/credentials) but never delete the row or its
      // WorkflowEvent history — this is a tombstone, not a hard delete.
      await prisma.expertProfile.update({ where: { id: profile.id }, data: buildPiiTombstonePatch() });
      return { deleted: expertProfileId };
    },
    { connection: connection() },
  );
}
