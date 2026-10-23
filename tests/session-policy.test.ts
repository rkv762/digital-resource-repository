import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_CONCURRENT_SESSIONS,
  decideSessionAdmission,
  idleTimeoutMinutes,
  isSessionIdleExpired,
} from '../lib/session-policy';

function sessions(n: number) {
  return Array.from({ length: n }, (_, i) => ({ id: `s${i}`, issuedAt: new Date(2026, 0, 1, 0, i) }));
}

describe('concurrent session limiting (FR-2.3)', () => {
  it('admits a new session under the 5-device limit', () => {
    expect(decideSessionAdmission(sessions(MAX_CONCURRENT_SESSIONS - 1)).admit).toBe(true);
  });

  it('blocks a 6th concurrent session under BLOCK policy', () => {
    const decision = decideSessionAdmission(sessions(MAX_CONCURRENT_SESSIONS), 'BLOCK');
    expect(decision.admit).toBe(false);
  });

  it('admits and revokes the oldest session under TERMINATE_OLDEST policy', () => {
    const active = sessions(MAX_CONCURRENT_SESSIONS);
    const decision = decideSessionAdmission(active, 'TERMINATE_OLDEST');
    expect(decision.admit).toBe(true);
    expect(decision.revokeSessionId).toBe('s0');
  });
});

describe('idle session timeout (FR-1.7)', () => {
  const OLD_ENV = process.env;
  beforeEach(() => {
    process.env = { ...OLD_ENV };
  });
  afterEach(() => {
    process.env = OLD_ENV;
  });

  it('defaults to 30 minutes when unset', () => {
    delete process.env.SESSION_IDLE_TIMEOUT_MINUTES;
    expect(idleTimeoutMinutes()).toBe(30);
  });

  it('honours SESSION_IDLE_TIMEOUT_MINUTES when set', () => {
    process.env.SESSION_IDLE_TIMEOUT_MINUTES = '10';
    expect(idleTimeoutMinutes()).toBe(10);
  });

  it('flags a session idle past the timeout', () => {
    process.env.SESSION_IDLE_TIMEOUT_MINUTES = '30';
    const lastSeen = new Date('2026-01-01T00:00:00Z');
    const justOver = new Date(lastSeen.getTime() + 31 * 60_000);
    expect(isSessionIdleExpired(lastSeen, justOver)).toBe(true);
  });

  it('does not flag a session within the timeout', () => {
    process.env.SESSION_IDLE_TIMEOUT_MINUTES = '30';
    const lastSeen = new Date('2026-01-01T00:00:00Z');
    const withinWindow = new Date(lastSeen.getTime() + 29 * 60_000);
    expect(isSessionIdleExpired(lastSeen, withinWindow)).toBe(false);
  });
});
