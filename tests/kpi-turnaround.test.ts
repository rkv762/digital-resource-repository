import { describe, expect, it } from 'vitest';
import { computeTurnaround, computeTurnaroundByItem, averageHours } from '../lib/kpi/turnaround';

function ev(contentItemId: string, fromState: string, toState: string, createdAt: string) {
  return { contentItemId, fromState, toState, createdAt: new Date(createdAt) };
}

describe('lib/kpi/turnaround (FR-11.2)', () => {
  it('computes total and per-stage turnaround for a clean single pass', () => {
    const events = [
      ev('item-1', 'DRAFT', 'SUBMITTED', '2026-01-01T00:00:00Z'),
      ev('item-1', 'SUBMITTED', 'UNDER_REVIEW', '2026-01-01T02:00:00Z'), // Admin took 2h
      ev('item-1', 'UNDER_REVIEW', 'PENDING_APPROVAL', '2026-01-01T06:00:00Z'), // Reviewer took 4h
      ev('item-1', 'PENDING_APPROVAL', 'PUBLISHED', '2026-01-01T10:00:00Z'), // Approver took 4h
    ];
    const result = computeTurnaround(events);
    expect(result.contentItemId).toBe('item-1');
    expect(result.decision).toBe('PUBLISHED');
    expect(result.totalHours).toBe(10);
    expect(result.stageHours.admin).toBe(2);
    expect(result.stageHours.reviewer).toBe(4);
    expect(result.stageHours.approver).toBe(4);
  });

  it('returns nulls when there is no decision yet (still in flight)', () => {
    const events = [
      ev('item-2', 'DRAFT', 'SUBMITTED', '2026-01-01T00:00:00Z'),
      ev('item-2', 'SUBMITTED', 'UNDER_REVIEW', '2026-01-01T02:00:00Z'),
    ];
    const result = computeTurnaround(events);
    expect(result.decision).toBeNull();
    expect(result.decidedAt).toBeNull();
    expect(result.totalHours).toBeNull();
    expect(result.stageHours.reviewer).toBeNull();
    expect(result.stageHours.approver).toBeNull();
    // Admin stage already happened and is still reportable.
    expect(result.stageHours.admin).toBe(2);
  });

  it('measures from the most recent resubmission after a RETURNED loop, not the original submission', () => {
    const events = [
      ev('item-3', 'DRAFT', 'SUBMITTED', '2026-01-01T00:00:00Z'),
      ev('item-3', 'SUBMITTED', 'RETURNED', '2026-01-01T01:00:00Z'),
      ev('item-3', 'RETURNED', 'SUBMITTED', '2026-01-05T00:00:00Z'), // resubmitted days later
      ev('item-3', 'SUBMITTED', 'UNDER_REVIEW', '2026-01-05T01:00:00Z'),
      ev('item-3', 'UNDER_REVIEW', 'PENDING_APPROVAL', '2026-01-05T03:00:00Z'),
      ev('item-3', 'PENDING_APPROVAL', 'PUBLISHED', '2026-01-05T05:00:00Z'),
    ];
    const result = computeTurnaround(events);
    expect(result.submittedAt).toEqual(new Date('2026-01-05T00:00:00Z'));
    expect(result.totalHours).toBe(5); // not the ~5-day span from the original submission
  });

  it('reflects a PENDING_APPROVAL -> UNDER_REVIEW -> PENDING_APPROVAL loop in the approver stage, not dropped', () => {
    const events = [
      ev('item-4', 'DRAFT', 'SUBMITTED', '2026-01-01T00:00:00Z'),
      ev('item-4', 'SUBMITTED', 'UNDER_REVIEW', '2026-01-01T01:00:00Z'),
      ev('item-4', 'UNDER_REVIEW', 'PENDING_APPROVAL', '2026-01-01T02:00:00Z'),
      ev('item-4', 'PENDING_APPROVAL', 'UNDER_REVIEW', '2026-01-01T03:00:00Z'), // Approver bounces back
      ev('item-4', 'UNDER_REVIEW', 'PENDING_APPROVAL', '2026-01-01T08:00:00Z'), // Reviewer re-forwards
      ev('item-4', 'PENDING_APPROVAL', 'REJECTED', '2026-01-01T09:00:00Z'),
    ];
    const result = computeTurnaround(events);
    expect(result.decision).toBe('REJECTED');
    // Uses the LAST hand-off into PENDING_APPROVAL before the decision (08:00), not the first (02:00).
    expect(result.stageHours.approver).toBe(1);
  });

  it('handles an item with no events gracefully', () => {
    const result = computeTurnaround([]);
    expect(result.submittedAt).toBeNull();
    expect(result.totalHours).toBeNull();
  });

  it('groups a flat event list by contentItemId', () => {
    const events = [
      ev('a', 'DRAFT', 'SUBMITTED', '2026-01-01T00:00:00Z'),
      ev('a', 'SUBMITTED', 'UNDER_REVIEW', '2026-01-01T01:00:00Z'),
      ev('a', 'UNDER_REVIEW', 'PENDING_APPROVAL', '2026-01-01T02:00:00Z'),
      ev('a', 'PENDING_APPROVAL', 'PUBLISHED', '2026-01-01T03:00:00Z'),
      ev('b', 'DRAFT', 'SUBMITTED', '2026-01-02T00:00:00Z'),
      ev('b', 'SUBMITTED', 'UNDER_REVIEW', '2026-01-02T05:00:00Z'),
      ev('b', 'UNDER_REVIEW', 'PENDING_APPROVAL', '2026-01-02T06:00:00Z'),
      ev('b', 'PENDING_APPROVAL', 'PUBLISHED', '2026-01-02T07:00:00Z'),
    ];
    const byItem = computeTurnaroundByItem(events);
    expect(byItem.size).toBe(2);
    expect(byItem.get('a')!.totalHours).toBe(3);
    expect(byItem.get('b')!.totalHours).toBe(7);

    const avg = averageHours(Array.from(byItem.values()), 'totalHours');
    expect(avg).toBe(5);
  });

  it('averageHours ignores null values rather than treating them as zero', () => {
    const results = [
      { contentItemId: 'x', submittedAt: null, decidedAt: null, decision: null, totalHours: 10, stageHours: { admin: null, reviewer: null, approver: null } },
      { contentItemId: 'y', submittedAt: null, decidedAt: null, decision: null, totalHours: null, stageHours: { admin: null, reviewer: null, approver: null } },
    ];
    expect(averageHours(results, 'totalHours')).toBe(10);
  });
});
