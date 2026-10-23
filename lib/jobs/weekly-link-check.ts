import { prisma } from '../prisma';

// FR-3.8: weekly broken-link check for External Link items, reporting to
// Admin. Moved out of a BullMQ worker (worker/jobs/link-check.ts, now
// removed) into a plain function invoked by app/api/cron/weekly/route.ts on
// Vercel Cron's schedule.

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

export async function runWeeklyLinkCheck() {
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
}
