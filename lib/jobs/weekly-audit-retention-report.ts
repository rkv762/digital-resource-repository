import { prisma } from '../prisma';
import { retentionCutoffDate } from '../audit-retention';

// FR-12.1: retention is "at least 3 years" — this job NEVER deletes
// anything. It only reports (logs) how many AuditEvent rows have crossed
// the 3-year mark and are therefore *eligible* for archival to cold
// storage, which is an operational decision for ops to act on outside this
// app, not something this codebase does unprompted. Moved out of a BullMQ
// worker (worker/jobs/audit-retention.ts, now removed) into a plain
// function invoked by app/api/cron/weekly/route.ts.
export async function runWeeklyAuditRetentionReport() {
  const cutoff = retentionCutoffDate();
  const eligibleCount = await prisma.auditEvent.count({ where: { createdAt: { lt: cutoff } } });
  // eslint-disable-next-line no-console
  console.log(`[audit-retention] ${eligibleCount} AuditEvent row(s) older than ${cutoff.toISOString()} are eligible for archival (not deleted).`);
  return { eligibleCount };
}
