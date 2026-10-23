import type { WorkflowState } from '@prisma/client';

// FR-4.2/4.3/4.4: the governance workflow graph. Every submission routes
// first to Admin; Admin forwards to Reviewer; Reviewer forwards to Approver
// or returns to Admin; Approver publishes, rejects, or returns to Reviewer
// (closing the loop back into FR-4.3). FR-10.3's "route for update" outcome
// re-enters the same graph at UNDER_REVIEW.
//
// This is the single source of truth for which transitions are legal; API
// routes must call `transition()` rather than writing `state` directly, so
// an invalid jump (e.g. DRAFT -> PUBLISHED) is rejected before it reaches
// the database.

export type WorkflowActor = 'MEMBER' | 'ADMIN' | 'REVIEWER' | 'APPROVER';

const GRAPH: Record<WorkflowState, WorkflowState[]> = {
  DRAFT: ['SUBMITTED'],
  SUBMITTED: ['UNDER_REVIEW', 'RETURNED'], // Admin forwards to Reviewer, or bounces back immediately
  UNDER_REVIEW: ['PENDING_APPROVAL', 'RETURNED'],
  PENDING_APPROVAL: ['APPROVED', 'PUBLISHED', 'REJECTED', 'UNDER_REVIEW'], // Approver: confirm (+publish), reject, or return to Reviewer (FR-4.4)
  APPROVED: ['PUBLISHED'],
  PUBLISHED: ['UNDER_REVIEW', 'RETIRED'], // FR-10.3 route-for-update re-enters review; FR-10.4 retirement flag
  RETURNED: ['SUBMITTED', 'UNDER_REVIEW'], // submitter resubmits, or Admin forwards again after fixing it themselves
  REJECTED: [],
  RETIRED: ['UNDER_REVIEW'], // a retired item can be revived into the workflow if genuinely needed
};

// Which actor may *perform* a given transition. This is a workflow-role
// check (who is allowed to move the item), independent of lib/rbac.ts's
// coarser permission matrix and of the FR-2.9 recusal routing, which
// decides *which named Reviewer* gets assigned, not whether a transition
// is legal in the first place.
const TRANSITION_ACTORS: Record<string, WorkflowActor[]> = {
  'DRAFT->SUBMITTED': ['MEMBER', 'ADMIN'],
  'SUBMITTED->UNDER_REVIEW': ['ADMIN'],
  'SUBMITTED->RETURNED': ['ADMIN'],
  'UNDER_REVIEW->PENDING_APPROVAL': ['REVIEWER'],
  'UNDER_REVIEW->RETURNED': ['REVIEWER'],
  'PENDING_APPROVAL->APPROVED': ['APPROVER'],
  'PENDING_APPROVAL->PUBLISHED': ['APPROVER'],
  'PENDING_APPROVAL->REJECTED': ['APPROVER'],
  'PENDING_APPROVAL->UNDER_REVIEW': ['APPROVER'],
  'APPROVED->PUBLISHED': ['APPROVER', 'ADMIN'],
  'PUBLISHED->UNDER_REVIEW': ['ADMIN'], // FR-10.3 route-for-update
  'PUBLISHED->RETIRED': ['ADMIN'],
  'RETURNED->SUBMITTED': ['MEMBER', 'ADMIN'],
  'RETURNED->UNDER_REVIEW': ['ADMIN'],
  'RETIRED->UNDER_REVIEW': ['ADMIN'],
};

export function isValidTransition(from: WorkflowState, to: WorkflowState): boolean {
  return GRAPH[from]?.includes(to) ?? false;
}

export function allowedNextStates(from: WorkflowState): WorkflowState[] {
  return GRAPH[from] ?? [];
}

export class InvalidTransitionError extends Error {
  constructor(from: WorkflowState, to: WorkflowState) {
    super(`Illegal workflow transition: ${from} -> ${to}`);
    this.name = 'InvalidTransitionError';
  }
}

export class UnauthorizedTransitionError extends Error {
  constructor(from: WorkflowState, to: WorkflowState, actor: WorkflowActor) {
    super(`${actor} may not perform transition ${from} -> ${to}`);
    this.name = 'UnauthorizedTransitionError';
  }
}

/**
 * Validates a transition and returns the WorkflowEvent payload to persist
 * (contentItemId left for the caller to fill in). Throws on an illegal
 * state jump or an actor not entitled to perform it.
 */
export function transition(params: {
  from: WorkflowState;
  to: WorkflowState;
  actorId: string;
  actorRole: WorkflowActor;
  comment?: string;
}) {
  const { from, to, actorId, actorRole, comment } = params;

  if (!isValidTransition(from, to)) {
    throw new InvalidTransitionError(from, to);
  }

  const allowedActors = TRANSITION_ACTORS[`${from}->${to}`] ?? [];
  if (!allowedActors.includes(actorRole)) {
    throw new UnauthorizedTransitionError(from, to, actorRole);
  }

  return {
    fromState: from,
    toState: to,
    actorId,
    comment: comment ?? null,
    isRecusal: false,
  };
}

export function isTerminal(state: WorkflowState): boolean {
  return GRAPH[state]?.length === 0;
}
