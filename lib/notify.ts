import { prisma } from './prisma';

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
