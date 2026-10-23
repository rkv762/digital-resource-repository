import type { WorkflowActor } from './workflow';

// FR-7.7: "Before a Reviewer or Approver can act on a Gallery entry, require
// them to record a 'no financial interest' declaration; block the action
// until recorded." This is a hard server-side gate, not a UI checkbox a
// direct API call could bypass — every route that moves a TechnologyListing
// through a Reviewer or Approver transition must call
// assertFinancialInterestDeclared() before calling applyGenericTransition,
// and the check is re-derived from the persisted booleans, not trusted from
// the request body.

export interface FinancialInterestDeclarable {
  financialInterestDeclaredByReviewer: boolean;
  financialInterestDeclaredByApprover: boolean;
}

export class FinancialInterestNotDeclaredError extends Error {
  constructor(actorRole: WorkflowActor) {
    super(
      `${actorRole} must record a "no financial interest" declaration before acting on this Gallery entry (FR-7.7).`,
    );
    this.name = 'FinancialInterestNotDeclaredError';
  }
}

/**
 * Throws unless the acting Reviewer/Approver has already recorded their
 * declaration on this listing. Admin and Member actions are not gated by
 * this (FR-7.7 names Reviewer and Approver specifically); calling it for any
 * other actorRole always passes.
 */
export function assertFinancialInterestDeclared(
  actorRole: WorkflowActor,
  listing: FinancialInterestDeclarable,
): void {
  if (actorRole === 'REVIEWER' && !listing.financialInterestDeclaredByReviewer) {
    throw new FinancialInterestNotDeclaredError('REVIEWER');
  }
  if (actorRole === 'APPROVER' && !listing.financialInterestDeclaredByApprover) {
    throw new FinancialInterestNotDeclaredError('APPROVER');
  }
}
