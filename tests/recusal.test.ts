import { describe, expect, it } from 'vitest';
import { buildRecusalWorkflowEventData, resolveReviewerForItem } from '../lib/recusal';

describe('reviewer recusal routing (FR-2.9)', () => {
  it('assigns the candidate Reviewer when there is no Discom conflict', () => {
    const result = resolveReviewerForItem(
      { submittingOrganisationId: 'org-discom-a' },
      { userId: 'rev-1', organisationId: 'org-discom-b', alternateUserId: 'rev-1-alt' },
    );
    expect(result).toEqual({ assignedReviewerUserId: 'rev-1', isRecusal: false });
  });

  it('routes to the alternate when the Reviewer is from the submitting Discom', () => {
    const result = resolveReviewerForItem(
      { submittingOrganisationId: 'org-discom-a' },
      { userId: 'rev-1', organisationId: 'org-discom-a', alternateUserId: 'rev-1-alt' },
    );
    expect(result.assignedReviewerUserId).toBe('rev-1-alt');
    expect(result.isRecusal).toBe(true);
    expect(result.reason).toBe('reviewer-own-discom-conflict');
  });

  it('flags an unassignable conflict when no alternate is nominated', () => {
    const result = resolveReviewerForItem(
      { submittingOrganisationId: 'org-discom-a' },
      { userId: 'rev-1', organisationId: 'org-discom-a', alternateUserId: null },
    );
    expect(result.isRecusal).toBe(true);
    expect(result.reason).toBe('reviewer-own-discom-conflict-no-alternate');
  });

  it('treats a Reviewer with no organisation affiliation as never conflicted', () => {
    const result = resolveReviewerForItem(
      { submittingOrganisationId: 'org-discom-a' },
      { userId: 'rev-1', organisationId: null, alternateUserId: 'rev-1-alt' },
    );
    expect(result.isRecusal).toBe(false);
  });

  it('builds a WorkflowEvent payload marked isRecusal=true', () => {
    const payload = buildRecusalWorkflowEventData({
      contentItemId: 'item-1',
      fromState: 'SUBMITTED',
      toState: 'UNDER_REVIEW',
      actorId: 'rev-1-alt',
      reason: 'reviewer-own-discom-conflict',
    });
    expect(payload.isRecusal).toBe(true);
    expect(payload.comment).toContain('reviewer-own-discom-conflict');
  });
});
