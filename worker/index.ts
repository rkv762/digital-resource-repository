// Background worker process (`npm run worker`). Currently hosts the FR-3.8
// weekly external-link checker. Requires REDIS_URL to be reachable — not
// exercised end-to-end in this sandbox (no Redis running here); the queue
// and job logic are real and ready to run against docker-compose's redis.
import { createLinkCheckWorker, scheduleWeeklyLinkCheck } from './jobs/link-check';

async function main() {
  await scheduleWeeklyLinkCheck();
  const worker = createLinkCheckWorker();

  worker.on('completed', (job, result) => {
    // eslint-disable-next-line no-console
    console.log(`[worker] ${job.name} completed:`, result);
  });
  worker.on('failed', (job, err) => {
    // eslint-disable-next-line no-console
    console.error(`[worker] ${job?.name} failed:`, err.message);
  });

  // eslint-disable-next-line no-console
  console.log('[worker] external-link-check worker started, weekly schedule registered.');
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[worker] fatal startup error:', err);
  process.exit(1);
});
