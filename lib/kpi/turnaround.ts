// FR-11.2: Admin/Reviewer/Approver turnaround time per item, derived purely
// from the existing WorkflowEvent history (phases 2/4 already write a
// WorkflowEvent on every transition) — no new tracking field is added.
//
// Submission can happen more than once for the same item (RETURNED ->
// SUBMITTED resubmission, or RETIRED -> UNDER_REVIEW revival), and the
// PENDING_APPROVAL <-> UNDER_REVIEW loop can repeat before a final decision.
// The documented, deliberately simple rule this module applies: measure from
// the MOST RECENT "entered SUBMITTED" event to the FINAL decision event
// (APPROVED/PUBLISHED/REJECTED) that happened after it — i.e. one full pass
// through the pipeline, not the item's entire lifetime history. Per-stage
// splits use the first Admin hop and the LAST Reviewer->Approver hand-off
// before that decision, so a return-and-reforward loop is reflected in the
// Approver-stage duration rather than silently dropped.

export interface TurnaroundWorkflowEvent {
  contentItemId?: string | null;
  fromState: string;
  toState: string;
  createdAt: Date;
}

export interface TurnaroundResult {
  contentItemId: string | null;
  submittedAt: Date | null;
  decidedAt: Date | null;
  decision: string | null;
  totalHours: number | null;
  stageHours: {
    admin: number | null; // SUBMITTED -> UNDER_REVIEW (Admin's own turnaround)
    reviewer: number | null; // UNDER_REVIEW -> PENDING_APPROVAL (Reviewer's own turnaround)
    approver: number | null; // PENDING_APPROVAL -> decision (Approver's own turnaround)
  };
}

const DECISION_STATES = new Set(['APPROVED', 'PUBLISHED', 'REJECTED']);

function hoursBetween(a: Date, b: Date): number {
  return (b.getTime() - a.getTime()) / (1000 * 60 * 60);
}

export function computeTurnaround(events: TurnaroundWorkflowEvent[]): TurnaroundResult {
  const contentItemId = events.find((e) => e.contentItemId)?.contentItemId ?? null;
  const sorted = [...events].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  const submissionEvents = sorted.filter((e) => e.toState === 'SUBMITTED');
  const submittedEvent = submissionEvents[submissionEvents.length - 1] ?? null;
  const submittedAt = submittedEvent?.createdAt ?? null;

  const afterSubmission = submittedAt ? sorted.filter((e) => e.createdAt.getTime() >= submittedAt.getTime()) : sorted;

  const decisionEvent =
    [...afterSubmission].reverse().find((e) => DECISION_STATES.has(e.toState)) ?? null;

  const windowEvents = decisionEvent
    ? afterSubmission.filter((e) => e.createdAt.getTime() <= decisionEvent.createdAt.getTime())
    : afterSubmission;

  const adminEvent =
    windowEvents.find((e) => e.fromState === 'SUBMITTED' && e.toState === 'UNDER_REVIEW') ?? null;

  const reviewerEvent =
    [...windowEvents].reverse().find((e) => e.fromState === 'UNDER_REVIEW' && e.toState === 'PENDING_APPROVAL') ??
    null;

  const totalHours = submittedAt && decisionEvent ? hoursBetween(submittedAt, decisionEvent.createdAt) : null;
  const adminHours = submittedAt && adminEvent ? hoursBetween(submittedAt, adminEvent.createdAt) : null;
  const reviewerHours = adminEvent && reviewerEvent ? hoursBetween(adminEvent.createdAt, reviewerEvent.createdAt) : null;
  const approverHours =
    reviewerEvent && decisionEvent ? hoursBetween(reviewerEvent.createdAt, decisionEvent.createdAt) : null;

  return {
    contentItemId,
    submittedAt,
    decidedAt: decisionEvent?.createdAt ?? null,
    decision: decisionEvent?.toState ?? null,
    totalHours,
    stageHours: { admin: adminHours, reviewer: reviewerHours, approver: approverHours },
  };
}

/** Groups a flat WorkflowEvent list (e.g. a Prisma query across many items)
 * by contentItemId and computes a TurnaroundResult per item — the shape the
 * FR-11.3 KPI dashboard aggregates over. */
export function computeTurnaroundByItem(events: TurnaroundWorkflowEvent[]): Map<string, TurnaroundResult> {
  const byItem = new Map<string, TurnaroundWorkflowEvent[]>();
  for (const event of events) {
    if (!event.contentItemId) continue;
    const list = byItem.get(event.contentItemId) ?? [];
    list.push(event);
    byItem.set(event.contentItemId, list);
  }
  const results = new Map<string, TurnaroundResult>();
  for (const [id, itemEvents] of byItem) {
    results.set(id, computeTurnaround(itemEvents));
  }
  return results;
}

/** Simple average over whichever results have a non-null value for the given
 * field — used by the KPI dashboard to show e.g. "average total turnaround"
 * without a null decision/stage dragging the average down. */
export function averageHours(results: TurnaroundResult[], field: 'totalHours' | 'adminHours' | 'reviewerHours' | 'approverHours'): number | null {
  const values: number[] = [];
  for (const r of results) {
    const value =
      field === 'totalHours'
        ? r.totalHours
        : field === 'adminHours'
          ? r.stageHours.admin
          : field === 'reviewerHours'
            ? r.stageHours.reviewer
            : r.stageHours.approver;
    if (value !== null && Number.isFinite(value)) values.push(value);
  }
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}
