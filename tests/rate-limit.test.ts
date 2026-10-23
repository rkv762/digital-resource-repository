import { describe, expect, it } from 'vitest';
import { authRateLimitBuckets, countWithinWindow, evaluateRateLimit, AUTH_RATE_LIMIT_RULES } from '../lib/rate-limit';

// SRS 5.3: general auth-endpoint rate limiting (login/register/reset-password)
// — pure counting/window logic, kept free of Prisma so it's unit-testable
// without a live DB, matching lib/anonymous-rate-limit.ts's convention.
describe('lib/rate-limit (SRS 5.3)', () => {
  const now = new Date('2026-01-01T12:00:00Z');
  const rule = AUTH_RATE_LIMIT_RULES['login:ip']!;

  it('counts only timestamps within the given window', () => {
    const timestamps = [
      new Date(now.getTime() - 5 * 60 * 1000), // 5 min ago — counts (15 min window)
      new Date(now.getTime() - 20 * 60 * 1000), // 20 min ago — does not count
    ];
    expect(countWithinWindow(timestamps, now, rule.windowMs)).toBe(1);
  });

  it('allows a request under the limit', () => {
    const timestamps = Array.from({ length: 5 }, (_, i) => new Date(now.getTime() - i * 1000));
    const decision = evaluateRateLimit(timestamps, now, rule);
    expect(decision.allowed).toBe(true);
    expect(decision.count).toBe(5);
    expect(decision.limit).toBe(rule.limit);
  });

  it('blocks once the limit is reached', () => {
    const timestamps = Array.from({ length: rule.limit }, (_, i) => new Date(now.getTime() - i * 1000));
    const decision = evaluateRateLimit(timestamps, now, rule);
    expect(decision.allowed).toBe(false);
    expect(decision.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('"resets" naturally once old attempts age out of the window', () => {
    const timestamps = Array.from({ length: rule.limit }, () => new Date(now.getTime() - 2 * rule.windowMs));
    const decision = evaluateRateLimit(timestamps, now, rule);
    expect(decision.allowed).toBe(true);
    expect(decision.count).toBe(0);
  });

  it('builds an IP+account bucket pair for login/reset, IP-only for register', () => {
    const login = authRateLimitBuckets('login', '1.2.3.4', 'alice');
    expect(login).toEqual([
      { key: 'login:ip:1.2.3.4', rule: 'login:ip' },
      { key: 'login:account:alice', rule: 'login:account' },
    ]);

    const register = authRateLimitBuckets('register', '1.2.3.4', 'ignored@example.com');
    expect(register).toEqual([{ key: 'register:ip:1.2.3.4', rule: 'register:ip' }]);

    const reset = authRateLimitBuckets('reset', null, 'User@Example.com');
    expect(reset).toEqual([
      { key: 'reset:ip:unknown', rule: 'reset:ip' },
      { key: 'reset:account:user@example.com', rule: 'reset:account' },
    ]);
  });
});
