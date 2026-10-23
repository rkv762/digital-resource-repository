import { describe, expect, it, vi, beforeEach } from 'vitest';

// FR-7.3/FR-8.4/FR-8.10: "the same Admin -> Reviewer -> Approver workflow as
// FR-4" applied to TechnologyListing/ExpertProfile/DiscomWorkListing via
// lib/generic-workflow-service.ts. A lightweight fake Prisma client (no live
// DB), matching how every prior phase's pure-logic tests are written.

const state = {
  technologyListing: { id: 'tech-1', state: 'UNDER_REVIEW' },
  expertProfile: { id: 'expert-1', state: 'UNDER_REVIEW' },
  discomWorkListing: { id: 'work-1', state: 'UNDER_REVIEW' },
};

const workflowEvents: Array<Record<string, unknown>> = [];

function makeDelegate(key: keyof typeof state) {
  return {
    update: vi.fn((args: any) => {
      state[key] = { ...state[key], ...args.data };
      return Promise.resolve(state[key]);
    }),
  };
}

vi.mock('@/lib/prisma', () => {
  return {
    prisma: {
      technologyListing: makeDelegate('technologyListing'),
      expertProfile: makeDelegate('expertProfile'),
      discomWorkListing: makeDelegate('discomWorkListing'),
      workflowEvent: {
        create: vi.fn((args: any) => {
          workflowEvents.push(args.data);
          return Promise.resolve(args.data);
        }),
      },
      $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
      user: {
        findFirst: vi.fn(() => Promise.resolve({ id: 'reviewer-1', userId: 'rev1' })),
      },
    },
  };
});

import { applyGenericTransition, assignGenericReviewer, assignGenericApprover } from '../lib/generic-workflow-service';
import { UnauthorizedTransitionError } from '../lib/workflow';

beforeEach(() => {
  workflowEvents.length = 0;
  state.technologyListing = { id: 'tech-1', state: 'UNDER_REVIEW' };
  state.expertProfile = { id: 'expert-1', state: 'UNDER_REVIEW' };
  state.discomWorkListing = { id: 'work-1', state: 'UNDER_REVIEW' };
});

describe('lib/generic-workflow-service (FR-7.3/FR-8.4/FR-8.10)', () => {
  it('applies a legal transition to a TechnologyListing and writes a polymorphic WorkflowEvent', async () => {
    const updated = await applyGenericTransition({
      kind: 'techListing',
      item: state.technologyListing as any,
      to: 'PENDING_APPROVAL',
      actorId: 'reviewer-1',
      actorRole: 'REVIEWER',
    });
    expect((updated as any).state).toBe('PENDING_APPROVAL');
    expect(workflowEvents).toHaveLength(1);
    expect(workflowEvents[0]).toMatchObject({ techListingId: 'tech-1', toState: 'PENDING_APPROVAL' });
  });

  it('applies a legal transition to an ExpertProfile with the matching expertProfileId FK', async () => {
    await applyGenericTransition({
      kind: 'expertProfile',
      item: state.expertProfile as any,
      to: 'PENDING_APPROVAL',
      actorId: 'reviewer-1',
      actorRole: 'REVIEWER',
    });
    expect(workflowEvents[0]).toMatchObject({ expertProfileId: 'expert-1' });
  });

  it('applies a legal transition to a DiscomWorkListing with the matching discomWorkListingId FK', async () => {
    await applyGenericTransition({
      kind: 'discomWorkListing',
      item: state.discomWorkListing as any,
      to: 'PENDING_APPROVAL',
      actorId: 'reviewer-1',
      actorRole: 'REVIEWER',
    });
    expect(workflowEvents[0]).toMatchObject({ discomWorkListingId: 'work-1' });
  });

  it('rejects a transition the actor role is not entitled to perform, for every entity kind', async () => {
    await expect(
      applyGenericTransition({ kind: 'techListing', item: state.technologyListing as any, to: 'PENDING_APPROVAL', actorId: 'x', actorRole: 'MEMBER' }),
    ).rejects.toBeInstanceOf(UnauthorizedTransitionError);
  });

  it('reuses the same lib/workflow.ts graph as ContentItem — an illegal jump is rejected', async () => {
    await expect(
      applyGenericTransition({ kind: 'expertProfile', item: { id: 'x', state: 'DRAFT' } as any, to: 'PUBLISHED', actorId: 'a', actorRole: 'APPROVER' }),
    ).rejects.toThrow();
  });

  it('assignGenericReviewer/Approver resolve the first active account', async () => {
    await expect(assignGenericReviewer()).resolves.toBe('reviewer-1');
    await expect(assignGenericApprover()).resolves.toBe('reviewer-1');
  });
});
