import { describe, expect, it } from 'vitest';
import {
  InvalidTransitionError,
  UnauthorizedTransitionError,
  allowedNextStates,
  isTerminal,
  isValidTransition,
  transition,
} from '../lib/workflow';

describe('lib/workflow state machine (FR-4.2, FR-4.3, FR-4.4, FR-10.3)', () => {
  it('accepts the straight-through happy path', () => {
    expect(isValidTransition('DRAFT', 'SUBMITTED')).toBe(true);
    expect(isValidTransition('SUBMITTED', 'UNDER_REVIEW')).toBe(true);
    expect(isValidTransition('UNDER_REVIEW', 'PENDING_APPROVAL')).toBe(true);
    expect(isValidTransition('PENDING_APPROVAL', 'PUBLISHED')).toBe(true);
  });

  it('rejects illegal jumps', () => {
    expect(isValidTransition('DRAFT', 'PUBLISHED')).toBe(false);
    expect(isValidTransition('SUBMITTED', 'PENDING_APPROVAL')).toBe(false);
    expect(isValidTransition('REJECTED', 'PUBLISHED')).toBe(false);
  });

  it('closes the FR-4.3/4.4 loop: approver can return to reviewer, who can forward again', () => {
    expect(isValidTransition('PENDING_APPROVAL', 'UNDER_REVIEW')).toBe(true);
    expect(isValidTransition('UNDER_REVIEW', 'PENDING_APPROVAL')).toBe(true);
  });

  it('supports FR-10.3 route-for-update from a published item', () => {
    expect(isValidTransition('PUBLISHED', 'UNDER_REVIEW')).toBe(true);
  });

  it('REJECTED and RETIRED-without-revival are terminal/near-terminal as modeled', () => {
    expect(isTerminal('REJECTED')).toBe(true);
    expect(allowedNextStates('RETIRED')).toEqual(['UNDER_REVIEW']);
  });

  it('transition() returns a WorkflowEvent payload for a valid, authorized move', () => {
    const event = transition({ from: 'SUBMITTED', to: 'UNDER_REVIEW', actorId: 'admin1', actorRole: 'ADMIN' });
    expect(event).toMatchObject({ fromState: 'SUBMITTED', toState: 'UNDER_REVIEW', actorId: 'admin1' });
  });

  it('transition() throws InvalidTransitionError on an illegal state jump', () => {
    expect(() => transition({ from: 'DRAFT', to: 'PUBLISHED', actorId: 'x', actorRole: 'ADMIN' })).toThrow(
      InvalidTransitionError,
    );
  });

  it('transition() throws UnauthorizedTransitionError when the wrong role attempts it', () => {
    expect(() =>
      transition({ from: 'UNDER_REVIEW', to: 'PENDING_APPROVAL', actorId: 'x', actorRole: 'MEMBER' }),
    ).toThrow(UnauthorizedTransitionError);
    expect(() =>
      transition({ from: 'PENDING_APPROVAL', to: 'PUBLISHED', actorId: 'x', actorRole: 'REVIEWER' }),
    ).toThrow(UnauthorizedTransitionError);
  });
});
