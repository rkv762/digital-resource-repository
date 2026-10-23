import { describe, expect, it } from 'vitest';
import {
  applyReassessmentOutcome,
  countersignNextReviewDate,
  isDueForReview,
  isReviewDateEffective,
  proposeNextReviewDate,
  setRetiredFlag,
} from '../lib/review-schedule';

describe('lib/review-schedule (FR-4.7, FR-10.1, FR-10.2, FR-10.3, FR-10.4)', () => {
  it('only Admin may propose a next-review date', () => {
    const result = proposeNextReviewDate('ADMIN', new Date('2027-01-01'));
    expect(result).toEqual({ nextReviewDate: new Date('2027-01-01'), nextReviewDateCountersigned: false });
    expect(() => proposeNextReviewDate('APPROVER', new Date())).toThrow();
  });

  it('a proposed date is not effective until countersigned', () => {
    const item = { nextReviewDate: new Date('2027-01-01'), nextReviewDateCountersigned: false, state: 'PUBLISHED' as const };
    expect(isReviewDateEffective(item)).toBe(false);
  });

  it('only Approver may countersign, and only when a date is pending', () => {
    const item = { nextReviewDate: new Date('2027-01-01'), nextReviewDateCountersigned: false, state: 'PUBLISHED' as const };
    expect(() => countersignNextReviewDate('ADMIN', item)).toThrow();
    expect(countersignNextReviewDate('APPROVER', item)).toEqual({ nextReviewDateCountersigned: true });
    expect(() =>
      countersignNextReviewDate('APPROVER', { nextReviewDate: null, nextReviewDateCountersigned: false, state: 'PUBLISHED' }),
    ).toThrow();
  });

  it('FR-10.2: an item is due only once countersigned, published, and past its date', () => {
    const past = new Date(Date.now() - 1000);
    const future = new Date(Date.now() + 100000);
    expect(isDueForReview({ nextReviewDate: past, nextReviewDateCountersigned: true, state: 'PUBLISHED' })).toBe(true);
    expect(isDueForReview({ nextReviewDate: past, nextReviewDateCountersigned: false, state: 'PUBLISHED' })).toBe(false);
    expect(isDueForReview({ nextReviewDate: future, nextReviewDateCountersigned: true, state: 'PUBLISHED' })).toBe(false);
    expect(isDueForReview({ nextReviewDate: past, nextReviewDateCountersigned: true, state: 'DRAFT' })).toBe(false);
  });

  it('FR-10.3: retain-as-current resets the date and clears countersignature', () => {
    const outcome = applyReassessmentOutcome('RETAIN_AS_CURRENT', { newNextReviewDate: new Date('2028-01-01') });
    expect(outcome).toEqual({
      nextReviewDate: new Date('2028-01-01'),
      nextReviewDateCountersigned: false,
      routeToWorkflow: false,
    });
  });

  it('FR-10.3: route-for-update re-enters the FR-4 workflow at UNDER_REVIEW', () => {
    expect(applyReassessmentOutcome('ROUTE_FOR_UPDATE')).toEqual({
      routeToWorkflow: true,
      targetState: 'UNDER_REVIEW',
    });
  });

  it('FR-10.4: retire/unretire only toggles the flag', () => {
    expect(setRetiredFlag(true).state).toBe('RETIRED');
    expect(setRetiredFlag(false)).toEqual({ retiredAt: null });
  });
});
