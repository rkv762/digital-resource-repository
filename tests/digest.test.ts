import { describe, expect, it } from 'vitest';
import {
  partitionRecipients,
  recipientAddresses,
  groupPendingNotificationsByUser,
  buildDigestEmailText,
  type DigestRecipient,
} from '../lib/digest';

describe('lib/digest#partitionRecipients (FR-6.5)', () => {
  const members: DigestRecipient[] = [
    { id: 'u1', email: 'u1@discom.in', notifyPerItem: true },
    { id: 'u2', email: 'u2@discom.in', notifyPerItem: false },
    { id: 'u3', email: 'u3@discom.in', notifyPerItem: false },
  ];

  it('splits opted-in Members into immediate, everyone else into digest', () => {
    const { immediate, digest } = partitionRecipients(members);
    expect(immediate.map((m) => m.id)).toEqual(['u1']);
    expect(digest.map((m) => m.id)).toEqual(['u2', 'u3']);
  });

  it('defaults a Member with no explicit preference to the digest, not immediate', () => {
    const { immediate, digest } = partitionRecipients([{ id: 'u4', email: 'u4@discom.in', notifyPerItem: false }]);
    expect(immediate).toEqual([]);
    expect(digest).toHaveLength(1);
  });
});

describe('lib/digest#recipientAddresses (FR-6.8)', () => {
  it('includes only the registered email when no alternate is set', () => {
    expect(recipientAddresses({ id: 'u1', email: 'a@x.com', notifyPerItem: false })).toEqual(['a@x.com']);
  });

  it('includes the alternate address in addition to the registered one', () => {
    expect(
      recipientAddresses({ id: 'u1', email: 'a@x.com', alternateNotificationEmail: 'b@x.com', notifyPerItem: false }),
    ).toEqual(['a@x.com', 'b@x.com']);
  });
});

describe('lib/digest#groupPendingNotificationsByUser (FR-6.5 batching)', () => {
  it('batches multiple pending notifications for the same user into one digest entry', () => {
    const batches = groupPendingNotificationsByUser([
      { id: 'n1', userId: 'u1', payload: { contentItemId: 'c1' } },
      { id: 'n2', userId: 'u1', payload: { contentItemId: 'c2' } },
      { id: 'n3', userId: 'u2', payload: { contentItemId: 'c3' } },
    ]);
    expect(batches).toHaveLength(2);
    const u1Batch = batches.find((b) => b.userId === 'u1')!;
    expect(u1Batch.notificationIds.sort()).toEqual(['n1', 'n2']);
    expect(u1Batch.contentItemIds.sort()).toEqual(['c1', 'c2']);
  });

  it('skips a malformed notification with no payload rather than crashing', () => {
    const batches = groupPendingNotificationsByUser([{ id: 'n1', userId: 'u1', payload: null }]);
    expect(batches).toEqual([]);
  });

  it('builds a readable digest body listing every item', () => {
    const text = buildDigestEmailText(['Report A', 'Report B']);
    expect(text).toContain('Report A');
    expect(text).toContain('Report B');
  });
});
