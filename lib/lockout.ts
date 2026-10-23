// FR-1.7: lock an account for 15 minutes after five consecutive failed
// sign-in attempts, log every failed attempt.
//
// Pure functions so they can be unit-tested against a fake Prisma client
// without a live database; the API route wires these to real `prisma.user`
// and `prisma.auditEvent` calls.

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 15;

export interface LockoutUserState {
  failedLoginCount: number;
  lockedUntil: Date | null;
}

export function isLockedOut(user: LockoutUserState, now: Date = new Date()): boolean {
  return Boolean(user.lockedUntil && user.lockedUntil.getTime() > now.getTime());
}

/** Computes the next failedLoginCount/lockedUntil after one more failed attempt. */
export function applyFailedAttempt(
  user: LockoutUserState,
  now: Date = new Date(),
): { failedLoginCount: number; lockedUntil: Date | null } {
  const failedLoginCount = user.failedLoginCount + 1;
  if (failedLoginCount >= MAX_FAILED_ATTEMPTS) {
    return {
      failedLoginCount,
      lockedUntil: new Date(now.getTime() + LOCKOUT_MINUTES * 60_000),
    };
  }
  return { failedLoginCount, lockedUntil: user.lockedUntil };
}

/** State to persist after a successful sign-in: counters reset. */
export function resetAfterSuccess(): { failedLoginCount: number; lockedUntil: null } {
  return { failedLoginCount: 0, lockedUntil: null };
}
