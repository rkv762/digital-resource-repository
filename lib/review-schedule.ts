import type { LoginType, WorkflowState } from '@prisma/client';

// FR-4.7/FR-10.1: Admin sets or modifies a ContentItem's scheduled
// next-review date, but the change has no effect until the Approver
// countersigns it. FR-10.2/10.3: once the (countersigned) date is reached,
// the item surfaces in the reassessment queue with two outcomes.

export interface ReviewScheduleItem {
  nextReviewDate: Date | null;
  nextReviewDateCountersigned: boolean;
  state: WorkflowState;
}

/**
 * Admin proposes a new/changed next-review date. This always clears any
 * prior countersignature — a change is not in effect until the Approver
 * signs off on *this* date, even if a previous date was already signed.
 */
export function proposeNextReviewDate(actorLoginType: LoginType, date: Date) {
  if (actorLoginType !== 'ADMIN') {
    throw new Error('Only Admin may set or modify the scheduled next-review date (FR-4.7).');
  }
  return { nextReviewDate: date, nextReviewDateCountersigned: false };
}

/** Approver countersigns the currently-proposed date, making it effective. */
export function countersignNextReviewDate(actorLoginType: LoginType, item: ReviewScheduleItem) {
  if (actorLoginType !== 'APPROVER') {
    throw new Error('Only Approver may countersign a scheduled next-review date (FR-4.7/FR-10.1).');
  }
  if (!item.nextReviewDate) {
    throw new Error('No next-review date is pending countersignature.');
  }
  return { nextReviewDateCountersigned: true };
}

/** True only when the item has an effective (countersigned) next-review date. */
export function isReviewDateEffective(item: ReviewScheduleItem): boolean {
  return item.nextReviewDate !== null && item.nextReviewDateCountersigned;
}

/** FR-10.2: an item is due for reassessment once its effective date has passed and it is live. */
export function isDueForReview(item: ReviewScheduleItem, asOf: Date = new Date()): boolean {
  return item.state === 'PUBLISHED' && isReviewDateEffective(item) && item.nextReviewDate! <= asOf;
}

export type ReassessmentOutcome = 'RETAIN_AS_CURRENT' | 'ROUTE_FOR_UPDATE';

/**
 * FR-10.3's two reassessment outcomes.
 * - RETAIN_AS_CURRENT: resets the next-review date (subject to a fresh
 *   Approver countersignature, same as any other change under FR-4.7).
 * - ROUTE_FOR_UPDATE: the item re-enters the FR-4 workflow (UNDER_REVIEW)
 *   for update/republication; the caller must still drive it through
 *   lib/workflow.ts#transition.
 */
export function applyReassessmentOutcome(
  outcome: ReassessmentOutcome,
  params: { newNextReviewDate?: Date } = {},
) {
  if (outcome === 'RETAIN_AS_CURRENT') {
    if (!params.newNextReviewDate) {
      throw new Error('RETAIN_AS_CURRENT requires a newNextReviewDate to propose.');
    }
    return {
      nextReviewDate: params.newNextReviewDate,
      nextReviewDateCountersigned: false,
      routeToWorkflow: false as const,
    };
  }
  return { routeToWorkflow: true as const, targetState: 'UNDER_REVIEW' as const };
}

/** FR-10.4: the archival workflow itself is out of scope (SRS Section 7) — only the flag. */
export function setRetiredFlag(retired: boolean) {
  return retired
    ? { state: 'RETIRED' as const, retiredAt: new Date() }
    : { retiredAt: null };
}
