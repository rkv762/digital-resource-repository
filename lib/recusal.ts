// FR-2.9: automatically route an item submitted by the Reviewer's own Discom
// to the alternate Reviewer, and record the recusal in the audit trail.
//
// The content workflow itself (FR-4) ships in a later phase; this module is
// a reusable, already-tested building block for it. It takes a minimal
// shape of the item/reviewer so it has no compile-time dependency on the
// (future) workflow service.

export interface RecusalItem {
  /** organisationId of the Discom that submitted the item */
  submittingOrganisationId: string;
}

export interface RecusalReviewerCandidate {
  userId: string;
  /** organisationId the Reviewer is affiliated with, if any (Reviewers are
   * named individuals and are not necessarily tied to a Discom, but when a
   * Reviewer *is* tied to the submitting Discom, FR-2.9 applies). */
  organisationId: string | null;
  /** userId of the nominated alternate for this Reviewer (User.isAlternateFor
   * points the other way: the alternate's own User.isAlternateFor holds this
   * reviewer's userId). Pass the already-resolved alternate's userId here. */
  alternateUserId: string | null;
}

export interface RecusalResolution {
  /** userId of the reviewer who should actually review the item */
  assignedReviewerUserId: string;
  isRecusal: boolean;
  reason?: string;
}

/**
 * Resolves which Reviewer should handle an item, applying the recusal rule.
 *
 * - If the candidate Reviewer's own Discom submitted the item, and an
 *   alternate is nominated, route to the alternate and flag isRecusal.
 * - If recusal is required but no alternate is nominated, this is a
 *   configuration error the caller (FR-4 workflow) must surface to Admin —
 *   we still return the candidate so the caller has a value, but it is
 *   marked as a recusal; it is the caller's job to block assignment.
 */
export function resolveReviewerForItem(
  item: RecusalItem,
  reviewerCandidate: RecusalReviewerCandidate,
): RecusalResolution {
  const conflicted =
    reviewerCandidate.organisationId !== null &&
    reviewerCandidate.organisationId === item.submittingOrganisationId;

  if (!conflicted) {
    return { assignedReviewerUserId: reviewerCandidate.userId, isRecusal: false };
  }

  if (reviewerCandidate.alternateUserId) {
    return {
      assignedReviewerUserId: reviewerCandidate.alternateUserId,
      isRecusal: true,
      reason: 'reviewer-own-discom-conflict',
    };
  }

  // No alternate configured — caller must treat this as unassignable and
  // escalate to Admin rather than let the conflicted Reviewer proceed.
  return {
    assignedReviewerUserId: reviewerCandidate.userId,
    isRecusal: true,
    reason: 'reviewer-own-discom-conflict-no-alternate',
  };
}

/** Builds the WorkflowEvent payload shape for a recusal, ready for `prisma.workflowEvent.create`. */
export function buildRecusalWorkflowEventData(params: {
  contentItemId: string;
  fromState: string;
  toState: string;
  actorId: string;
  reason: string;
}) {
  return {
    contentItemId: params.contentItemId,
    fromState: params.fromState,
    toState: params.toState,
    actorId: params.actorId,
    comment: `Auto-recusal: ${params.reason}`,
    isRecusal: true,
  };
}
