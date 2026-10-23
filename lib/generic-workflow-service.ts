import type { WorkflowState } from '@prisma/client';
import { prisma } from './prisma';
import { transition, type WorkflowActor } from './workflow';

// FR-7.3/FR-8.4/FR-8.10: "the same Admin -> Reviewer -> Approver workflow as
// FR-4". lib/workflow.ts's transition graph (the GRAPH/TRANSITION_ACTORS
// tables) is already generic over WorkflowState + WorkflowActor, not
// ContentItem — only lib/content-workflow-service.ts#applyTransition is
// hard-wired to `prisma.contentItem`. Rather than duplicate the transition
// logic for TechnologyListing/ExpertProfile/DiscomWorkListing (and risk the
// three copies drifting apart), this module reuses lib/workflow.ts directly
// and generalises only the "persist the new state + write the polymorphic
// WorkflowEvent" half, which is the only part that is genuinely
// model-specific (a different Prisma model, a different WorkflowEvent FK
// column).

export type GenericWorkflowEntityKind = 'techListing' | 'expertProfile' | 'discomWorkListing';

// Keys into `prisma` (the actual Prisma Client model delegate names).
const MODEL_DELEGATE: Record<GenericWorkflowEntityKind, 'technologyListing' | 'expertProfile' | 'discomWorkListing'> = {
  techListing: 'technologyListing',
  expertProfile: 'expertProfile',
  discomWorkListing: 'discomWorkListing',
};

// The WorkflowEvent column that points at this kind of entity (schema already
// has all three as optional FKs alongside contentItemId).
const WORKFLOW_EVENT_FK: Record<GenericWorkflowEntityKind, 'techListingId' | 'expertProfileId' | 'discomWorkListingId'> = {
  techListing: 'techListingId',
  expertProfile: 'expertProfileId',
  discomWorkListing: 'discomWorkListingId',
};

/**
 * Shared chokepoint for every FR-7/FR-8 state move, the equivalent of
 * lib/content-workflow-service.ts#applyTransition for the three non-
 * ContentItem workflow entities. Validates the transition via the same
 * lib/workflow.ts graph Content items use, persists the new state and the
 * polymorphic WorkflowEvent in one DB transaction.
 */
export async function applyGenericTransition(params: {
  kind: GenericWorkflowEntityKind;
  item: { id: string; state: WorkflowState };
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

  const delegateName = MODEL_DELEGATE[params.kind];
  const fkField = WORKFLOW_EVENT_FK[params.kind];
  // Prisma's TS delegate types differ per model; a typed union covering all
  // three "update" calls would need near-duplicate code anyway, so this one
  // generic function takes a narrow, deliberate `any` here rather than
  // triplicating the function body (which is what FR-7.3/8.4/8.10 explicitly
  // asked to avoid).
  const delegate = (prisma as any)[delegateName];

  const [updated] = await prisma.$transaction([
    delegate.update({ where: { id: params.item.id }, data: { state: params.to, ...(params.extraData ?? {}) } }),
    prisma.workflowEvent.create({ data: { ...event, [fkField]: params.item.id } }),
  ]);

  return updated;
}

/** Generic "assign the first active Reviewer" helper, matching the ContentItem
 * convention documented in docs/implementation-status.md (Phase 2) — a real
 * assignment pool is out of scope here too. FR-2.9 recusal does not apply to
 * these modules (they have no submitting-Discom concept the way ContentItem
 * does), so unlike assignReviewer() for ContentItem this has no recusal step. */
export async function assignGenericReviewer() {
  const reviewer = await prisma.user.findFirst({ where: { loginType: 'REVIEWER', isActive: true }, orderBy: { createdAt: 'asc' } });
  if (!reviewer) throw new Error('No active Reviewer account is configured.');
  return reviewer.id;
}

export async function assignGenericApprover() {
  const approver = await prisma.user.findFirst({ where: { loginType: 'APPROVER', isActive: true }, orderBy: { createdAt: 'asc' } });
  if (!approver) throw new Error('No active Approver account is configured.');
  return approver.id;
}
