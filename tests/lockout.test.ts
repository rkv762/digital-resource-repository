import { describe, expect, it } from 'vitest';
import {
  LOCKOUT_MINUTES,
  MAX_FAILED_ATTEMPTS,
  applyFailedAttempt,
  isLockedOut,
  resetAfterSuccess,
} from '../lib/lockout';

describe('account lockout (FR-1.7)', () => {
  const now = new Date('2026-01-01T00:00:00Z');

  it('does not lock before the 5th consecutive failure', () => {
    let state = { failedLoginCount: 0, lockedUntil: null as Date | null };
    for (let i = 0; i < MAX_FAILED_ATTEMPTS - 1; i++) {
      state = applyFailedAttempt(state, now);
    }
    expect(state.failedLoginCount).toBe(MAX_FAILED_ATTEMPTS - 1);
    expect(state.lockedUntil).toBeNull();
    expect(isLockedOut(state, now)).toBe(false);
  });

  it('locks for 15 minutes on the 5th consecutive failure', () => {
    let state = { failedLoginCount: 0, lockedUntil: null as Date | null };
    for (let i = 0; i < MAX_FAILED_ATTEMPTS; i++) {
      state = applyFailedAttempt(state, now);
    }
    expect(state.failedLoginCount).toBe(MAX_FAILED_ATTEMPTS);
    expect(state.lockedUntil).not.toBeNull();
    expect(isLockedOut(state, now)).toBe(true);

    const justBeforeUnlock = new Date(now.getTime() + LOCKOUT_MINUTES * 60_000 - 1000);
    expect(isLockedOut(state, justBeforeUnlock)).toBe(true);

    const afterUnlock = new Date(now.getTime() + LOCKOUT_MINUTES * 60_000 + 1000);
    expect(isLockedOut(state, afterUnlock)).toBe(false);
  });

  it('resets counters on a successful sign-in', () => {
    expect(resetAfterSuccess()).toEqual({ failedLoginCount: 0, lockedUntil: null });
  });
});
