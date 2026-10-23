// FR-6.5: email notification of newly published content, batched into a
// daily digest by default, with a Member opt-in (`User.notifyPerItem`) to
// per-item alerts instead. Pure batching/grouping logic here, so it's unit
// testable without a live DB/Redis; worker/jobs/digest.ts and lib/notify.ts
// do the actual Prisma/mail side-effects on top of these functions.

export interface DigestRecipient {
  id: string;
  email: string;
  alternateNotificationEmail?: string | null; // FR-6.8
  notifyPerItem: boolean;
}

export interface RecipientPartition {
  immediate: DigestRecipient[]; // notify as soon as each item publishes
  digest: DigestRecipient[]; // batch into the periodic (daily) digest
}

/** FR-6.5: split Members by their per-item vs digest preference. */
export function partitionRecipients(members: DigestRecipient[]): RecipientPartition {
  const immediate: DigestRecipient[] = [];
  const digest: DigestRecipient[] = [];
  for (const member of members) {
    (member.notifyPerItem ? immediate : digest).push(member);
  }
  return { immediate, digest };
}

/** FR-6.8: a Member's digest/alert goes to both the registered and (if set) alternate address. */
export function recipientAddresses(member: DigestRecipient): string[] {
  const addresses = [member.email];
  if (member.alternateNotificationEmail) addresses.push(member.alternateNotificationEmail);
  return addresses;
}

export interface PendingDigestNotification {
  id: string;
  userId: string;
  payload: { contentItemId: string; title?: string } | null;
}

export interface DigestBatch {
  userId: string;
  notificationIds: string[];
  contentItemIds: string[];
}

/**
 * Groups PENDING email notifications (one row per published item per
 * digest-opted Member, created at publish time) into a single batch per
 * user — so the periodic digest job sends one email per Member listing
 * every item published since their last digest, not one email per item.
 */
export function groupPendingNotificationsByUser(notifications: PendingDigestNotification[]): DigestBatch[] {
  const byUser = new Map<string, DigestBatch>();
  for (const n of notifications) {
    if (!n.payload?.contentItemId) continue;
    const existing = byUser.get(n.userId);
    if (existing) {
      existing.notificationIds.push(n.id);
      existing.contentItemIds.push(n.payload.contentItemId);
    } else {
      byUser.set(n.userId, {
        userId: n.userId,
        notificationIds: [n.id],
        contentItemIds: [n.payload.contentItemId],
      });
    }
  }
  return Array.from(byUser.values());
}

export function buildDigestEmailText(itemTitles: string[]): string {
  const lines = itemTitles.map((t) => `  - ${t}`).join('\n');
  return `The following content was newly published since your last digest (FR-6.5):\n\n${lines}\n\nSign in to the Digital Resource Repository to view these items.`;
}
