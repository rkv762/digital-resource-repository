// Background worker process (`npm run worker`). Currently hosts the FR-3.8
// weekly external-link checker. Requires REDIS_URL to be reachable — not
// exercised end-to-end in this sandbox (no Redis running here); the queue
// and job logic are real and ready to run against docker-compose's redis.
import { createLinkCheckWorker, scheduleWeeklyLinkCheck } from './jobs/link-check';
import { createDigestWorker, scheduleDailyDigest } from './jobs/digest';
import { createExpertPiiDeletionWorker } from './jobs/expert-pii-deletion';
import { createAuditRetentionWorker, scheduleWeeklyAuditRetentionReport } from './jobs/audit-retention';

function wire(worker: import('bullmq').Worker) {
  worker.on('completed', (job, result) => {
    // eslint-disable-next-line no-console
    console.log(`[worker] ${job.name} completed:`, result);
  });
  worker.on('failed', (job, err) => {
    // eslint-disable-next-line no-console
    console.error(`[worker] ${job?.name} failed:`, err.message);
  });
}

async function main() {
  await scheduleWeeklyLinkCheck();
  await scheduleDailyDigest(); // FR-6.5
  await scheduleWeeklyAuditRetentionReport(); // FR-12.1

  wire(createLinkCheckWorker());
  wire(createDigestWorker());
  wire(createExpertPiiDeletionWorker()); // FR-8.3 — delayed, one job per withdrawal, scheduled on demand
  wire(createAuditRetentionWorker()); // FR-12.1 — reports retention-eligible rows, never deletes

  // eslint-disable-next-line no-console
  console.log('[worker] external-link-check (weekly), content-digest (daily, FR-6.5), expert-pii-deletion (FR-8.3, on-demand delayed) and audit-retention-report (weekly, FR-12.1) workers started.');
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[worker] fatal startup error:', err);
  process.exit(1);
});
