import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { prisma } from '../../lib/prisma';

// FR-3.8: weekly broken-link check for External Link items, reporting to
// Admin. Defined as a BullMQ repeatable job — this module exports the queue
// and worker and registers the repeatable schedule; it does not itself keep
// a process alive (that's `npm run worker`, which imports this and the
// process just needs to stay running — see worker/index.ts).

const QUEUE_NAME = 'external-link-check';

function connection() {
  return new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', { maxRetriesPerRequest: null });
}

export function createLinkCheckQueue() {
  return new Queue(QUEUE_NAME, { connection: connection() });
}

/** Registers the weekly repeatable job (idempotent — BullMQ dedupes identical repeat configs). */
export async function scheduleWeeklyLinkCheck() {
  const queue = createLinkCheckQueue();
  await queue.add(
    'weekly-check',
    {},
    {
      repeat: { pattern: '0 3 * * 1' }, // every Monday 03:00
      jobId: 'weekly-external-link-check',
    },
  );
  await queue.close();
}

async function checkOneLink(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(10_000) });
    if (res.ok) return true;
    // Some servers reject HEAD; fall back to a lightweight GET.
    const getRes = await fetch(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(10_000) });
    return getRes.ok;
  } catch {
    return false;
  }
}

export function createLinkCheckWorker() {
  return new Worker(
    QUEUE_NAME,
    async () => {
      const items = await prisma.contentItem.findMany({
        where: { isExternalLink: true, externalUrl: { not: null }, state: 'PUBLISHED' },
      });

      const brokenIds: string[] = [];
      for (const item of items) {
        const ok = await checkOneLink(item.externalUrl!);
        await prisma.contentItem.update({
          where: { id: item.id },
          data: { externalLinkLastCheckedAt: new Date(), externalLinkBroken: !ok },
        });
        if (!ok) brokenIds.push(item.id);
      }

      if (brokenIds.length > 0) {
        const admins = await prisma.user.findMany({ where: { loginType: 'ADMIN', isActive: true } });
        await prisma.notification.createMany({
          data: admins.map((admin) => ({
            userId: admin.id,
            channel: 'IN_PORTAL' as const,
            eventType: 'EXTERNAL_LINKS_BROKEN',
            payload: { contentItemIds: brokenIds },
            status: 'SENT' as const,
            sentAt: new Date(),
          })),
        });
      }

      return { checked: items.length, broken: brokenIds.length };
    },
    { connection: connection() },
  );
}
