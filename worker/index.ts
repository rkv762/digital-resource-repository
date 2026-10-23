// Background worker process (`npm run worker`). Currently hosts the FR-3.8
// weekly external-link checker. Requires REDIS_URL to be reachable — not
// exercised end-to-end in this sandbox (no Redis running here); the queue
// and job logic are real and ready to run against docker-compose's redis.
import { createLinkCheckWorker, scheduleWeeklyLinkCheck } from './jobs/link-check';
import { createDigestWorker, scheduleDailyDigest } from './jobs/digest';
import { createExpertPiiDeletionWorker } from './jobs/expert-pii-deletion';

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

  wire(createLinkCheckWorker());
  wire(createDigestWorker());
  wire(createExpertPiiDeletionWorker()); // FR-8.3 — delayed, one job per withdrawal, scheduled on demand

  // eslint-disable-next-line no-console
  console.log('[worker] external-link-check (weekly), content-digest (daily, FR-6.5) and expert-pii-deletion (FR-8.3, on-demand delayed) workers started.');
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[worker] fatal startup error:', err);
  process.exit(1);
});
