import type { ContentItem, WorkflowState } from '@prisma/client';
import { prisma } from './prisma';
import { resolveReviewerForItem, buildRecusalWorkflowEventData } from './recusal';
import { transition, type WorkflowActor } from './workflow';

// Shared chokepoint for every FR-4 state move: validates the transition via
// lib/workflow.ts, persists the new state and writes the WorkflowEvent in
// one place, so every API route (admin/reviewer/approver actions,
// reassessment) does this the same way instead of re-implementing it.
export async function applyTransition(params: {
  item: Pick<ContentItem, 'id' | 'state'>;
  to: WorkflowState;
  actorId: string;
  actorRole: WorkflowActor;
  comment?: string;
  extraData?: Record<string, unknown>;
}) {
  const event = transition({
    from: params.item.state,
    to: params.to,
    actorId: params.actorId,
    actorRole: params.actorRole,
    comment: params.comment,
  });

  const [updated] = await prisma.$transaction([
    prisma.contentItem.update({
      where: { id: params.item.id },
      data: { state: params.to, ...(params.extraData ?? {}) },
    }),
    prisma.workflowEvent.create({ data: { ...event, contentItemId: params.item.id } }),
  ]);

  return updated;
}

/**
 * FR-2.9: pick which Reviewer actually handles an item, applying the
 * recusal rule when the only/primary Reviewer candidate shares the
 * submitting item's Discom. Also writes the recusal WorkflowEvent so the
 * audit trail shows *why* the alternate was assigned (FR-4.6).
 */
export async function assignReviewer(item: Pick<ContentItem, 'id' | 'organisationId' | 'state'>) {
  const candidate = await prisma.user.findFirst({
    where: { loginType: 'REVIEWER', isActive: true },
    orderBy: { createdAt: 'asc' },
  });
  if (!candidate) {
    throw new Error('No active Reviewer account is configured.');
  }

  let alternateUserId: string | null = null;
  if (candidate.organisationId && candidate.organisationId === item.organisationId) {
    const alternate = await prisma.user.findFirst({
      where: { loginType: 'REVIEWER', isAlternateFor: candidate.userId, isActive: true },
    });
    alternateUserId = alternate?.id ?? null;
  }

  const resolution = resolveReviewerForItem(
    { submittingOrganisationId: item.organisationId ?? '' },
    { userId: candidate.id, organisationId: candidate.organisationId, alternateUserId },
  );

  if (resolution.isRecusal && resolution.reason === 'reviewer-own-discom-conflict-no-alternate') {
    throw new Error(
      'The only configured Reviewer shares this submission\'s Discom and no alternate is nominated; Admin must configure an alternate Reviewer before this item can be forwarded.',
    );
  }

  if (resolution.isRecusal) {
    await prisma.workflowEvent.create({
      data: buildRecusalWorkflowEventData({
        contentItemId: item.id,
        fromState: item.state,
        toState: 'UNDER_REVIEW',
        actorId: resolution.assignedReviewerUserId,
        reason: resolution.reason ?? 'reviewer-own-discom-conflict',
      }),
    });
  }

  return resolution.assignedReviewerUserId;
}

export async function assignApprover() {
  const approver = await prisma.user.findFirst({ where: { loginType: 'APPROVER', isActive: true }, orderBy: { createdAt: 'asc' } });
  if (!approver) {
    throw new Error('No active Approver account is configured.');
  }
  return approver.id;
}
