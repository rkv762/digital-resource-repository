import { prisma } from '../prisma';
import { sendMail } from '../mail';
import { groupPendingNotificationsByUser, buildDigestEmailText, recipientAddresses } from '../digest';

// FR-6.5: daily digest of newly published content for Members who have not
// opted into per-item alerts. lib/notify.ts#notifyMembersOfPublication
// writes one PENDING EMAIL Notification per digest-opted Member per
// published item at publish time; this groups every still-PENDING row by
// user (lib/digest.ts#groupPendingNotificationsByUser, unit tested), sends
// one email per user, and marks the rows SENT (or FAILED, left PENDING for
// retry on the next run, on a mail error).
//
// Moved out of a BullMQ worker (worker/jobs/digest.ts, now removed) into a
// plain function invoked by app/api/cron/daily/route.ts on Vercel Cron's
// schedule — no persistent worker process or Redis queue needed for a
// "run this once a day" job.
export async function runDailyDigest() {
  const pending = await prisma.notification.findMany({
    where: { channel: 'EMAIL', eventType: 'CONTENT_PUBLISHED', status: 'PENDING' },
  });

  const batches = groupPendingNotificationsByUser(
    pending.map((n) => ({ id: n.id, userId: n.userId, payload: n.payload as any })),
  );

  let sent = 0;
  let failed = 0;

  for (const batch of batches) {
    const user = await prisma.user.findUnique({ where: { id: batch.userId } });
    if (!user) continue;

    const items = await prisma.contentItem.findMany({
      where: { id: { in: batch.contentItemIds } },
      select: { title: true },
    });

    try {
      const addresses = recipientAddresses({
        id: user.id,
        email: user.email,
        alternateNotificationEmail: user.alternateNotificationEmail,
        notifyPerItem: user.notifyPerItem,
      });
      for (const to of addresses) {
        await sendMail({
          to,
          subject: 'Your daily Digital Resource Repository digest',
          text: buildDigestEmailText(items.map((i) => i.title)),
        });
      }
      await prisma.notification.updateMany({
        where: { id: { in: batch.notificationIds } },
        data: { status: 'SENT', sentAt: new Date() },
      });
      sent += 1;
    } catch (err) {
      console.error('[digest] failed to send to user', batch.userId, err);
      await prisma.notification.updateMany({
        where: { id: { in: batch.notificationIds } },
        data: { status: 'FAILED' },
      });
      failed += 1;
    }
  }

  return { usersBatched: batches.length, sent, failed };
}
