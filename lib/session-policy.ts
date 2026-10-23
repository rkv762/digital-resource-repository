// FR-2.3: up to five concurrent devices per Member login ID. On a sixth
// concurrent attempt, either block the new login or terminate the oldest
// active session, per an Admin-configurable policy (SystemConfig key
// "session.sixthDevicePolicy").

export const MAX_CONCURRENT_SESSIONS = 5;
export const SIXTH_DEVICE_POLICY_KEY = 'session.sixthDevicePolicy';

export type SixthDevicePolicy = 'BLOCK' | 'TERMINATE_OLDEST';
export const DEFAULT_SIXTH_DEVICE_POLICY: SixthDevicePolicy = 'BLOCK';

export interface ActiveSessionLike {
  id: string;
  issuedAt: Date;
}

export interface SessionAdmissionDecision {
  admit: boolean;
  /** Session id to revoke first, when policy is TERMINATE_OLDEST and the limit is exceeded. */
  revokeSessionId?: string;
}

/**
 * Decides whether a new session (e.g. a new device login) may be admitted,
 * given the user's current active sessions and the configured policy.
 * `activeSessions` must already exclude the device now logging in (a
 * returning device re-using its deviceId does not count against the limit).
 */
export function decideSessionAdmission(
  activeSessions: ActiveSessionLike[],
  policy: SixthDevicePolicy = DEFAULT_SIXTH_DEVICE_POLICY,
): SessionAdmissionDecision {
  if (activeSessions.length < MAX_CONCURRENT_SESSIONS) {
    return { admit: true };
  }

  if (policy === 'TERMINATE_OLDEST') {
    const oldest = [...activeSessions].sort((a, b) => a.issuedAt.getTime() - b.issuedAt.getTime())[0];
    return { admit: true, revokeSessionId: oldest?.id };
  }

  return { admit: false };
}

export function idleTimeoutMinutes(): number {
  const raw = process.env.SESSION_IDLE_TIMEOUT_MINUTES;
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 30;
}

export function isSessionIdleExpired(lastSeenAt: Date, now: Date = new Date()): boolean {
  const idleMs = idleTimeoutMinutes() * 60_000;
  return now.getTime() - lastSeenAt.getTime() > idleMs;
}
