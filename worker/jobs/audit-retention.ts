import { Queue, Worker } from 'bullmq';
import { prisma } from '../../lib/prisma';
import { retentionCutoffDate } from '../../lib/audit-retention';

// FR-12.1: retention is "at least 3 years" — this job NEVER deletes anything.
// It only reports (logs) how many AuditEvent rows have crossed the 3-year
// mark and are therefore *eligible* for archival to cold storage, which is an
// operational decision for ops to act on outside this app, not something
// this codebase does unprompted. Weekly, alongside the existing link-check
// job's cadence.
const QUEUE_NAME = 'audit-retention-report';

function connection() {
  return { connection: { url: process.env.REDIS_URL ?? 'redis://localhost:6379' } };
}

export async function scheduleWeeklyAuditRetentionReport() {
  const queue = new Queue(QUEUE_NAME, connection());
  await queue.add(
    'report',
    {},
    { repeat: { pattern: '0 4 * * 1' }, removeOnComplete: true, removeOnFail: true }, // Monday 04:00
  );
}

export function createAuditRetentionWorker() {
  return new Worker(
    QUEUE_NAME,
    async () => {
      const cutoff = retentionCutoffDate();
      const eligibleCount = await prisma.auditEvent.count({ where: { createdAt: { lt: cutoff } } });
      // eslint-disable-next-line no-console
      console.log(`[audit-retention] ${eligibleCount} AuditEvent row(s) older than ${cutoff.toISOString()} are eligible for archival (not deleted).`);
      return { eligibleCount };
    },
    connection(),
  );
}
