import { prisma } from './prisma';
import { sendMail } from './mail';
import { partitionRecipients, recipientAddresses, buildDigestEmailText } from './digest';

// FR-4.8: notify the submitter in-portal (minimum) on return/approve/reject.
// Reuses the existing Notification model rather than inventing a new one.
export async function notifyInPortal(params: {
  userId: string;
  eventType: 'CONTENT_APPROVED' | 'CONTENT_REJECTED' | 'CONTENT_RETURNED' | 'CONTENT_REASSESSMENT_DUE';
  payload?: Record<string, unknown>;
}) {
  await prisma.notification.create({
    data: {
      userId: params.userId,
      channel: 'IN_PORTAL',
      eventType: params.eventType,
      payload: params.payload as any,
      status: 'SENT', // in-portal notifications are "sent" the moment the row exists
      sentAt: new Date(),
    },
  });
}

/**
 * FR-6.5/FR-6.8: notify every active Member of a newly published item. A
 * Member who opted into per-item alerts (`notifyPerItem`) gets an immediate
 * email now (to their registered address and, if set, the FR-6.8 alternate);
 * everyone else gets a PENDING EMAIL Notification row that
 * lib/jobs/daily-digest.ts later batches into their next periodic digest. Not
 * wired into FR-4's generic notifyInPortal above because this is a
 * repository-wide broadcast to every Member, not a single actor's workflow
 * notification.
 */
export async function notifyMembersOfPublication(contentItemId: string, title: string) {
  const members = await prisma.user.findMany({
    where: { loginType: 'MEMBER', isActive: true },
    select: { id: true, email: true, alternateNotificationEmail: true, notifyPerItem: true },
  });

  const { immediate, digest } = partitionRecipients(members);

  for (const member of immediate) {
    const addresses = recipientAddresses(member);
    for (const to of addresses) {
      await sendMail({
        to,
        subject: 'New content published',
        text: buildDigestEmailText([title]),
      });
    }
    await prisma.notification.create({
      data: {
        userId: member.id,
        channel: 'EMAIL',
        eventType: 'CONTENT_PUBLISHED',
        payload: { contentItemId, title } as any,
        status: 'SENT',
        sentAt: new Date(),
      },
    });
  }

  if (digest.length > 0) {
    await prisma.notification.createMany({
      data: digest.map((member) => ({
        userId: member.id,
        channel: 'EMAIL' as const,
        eventType: 'CONTENT_PUBLISHED',
        payload: { contentItemId, title } as any,
        status: 'PENDING' as const,
      })),
    });
  }
}
