import { describe, expect, it } from 'vitest';
import { countWithinWindow, evaluateAnonymousDownloadRateLimit, RATE_LIMIT_WINDOW_MS } from '../lib/anonymous-rate-limit';

// FR-13.7: anonymous download rate limiting — counting and window/"reset"
// logic, kept pure (no Prisma) so it's unit-testable without a live DB.
describe('lib/anonymous-rate-limit (FR-13.7)', () => {
  const now = new Date('2026-01-01T12:00:00Z');

  it('counts only timestamps within the trailing 1-hour window', () => {
    const timestamps = [
      new Date(now.getTime() - 10 * 60 * 1000), // 10 min ago — counts
      new Date(now.getTime() - 59 * 60 * 1000), // 59 min ago — counts
      new Date(now.getTime() - 61 * 60 * 1000), // 61 min ago — does not count
      new Date(now.getTime() - 2 * RATE_LIMIT_WINDOW_MS), // 2h ago — does not count
    ];
    expect(countWithinWindow(timestamps, now)).toBe(2);
  });

  it('allows a download under the limit', () => {
    const timestamps = Array.from({ length: 10 }, (_, i) => new Date(now.getTime() - i * 60 * 1000));
    const decision = evaluateAnonymousDownloadRateLimit(timestamps, now, 50);
    expect(decision).toEqual({ allowed: true, requiresCaptcha: false, count: 10, limit: 50 });
  });

  it('requires CAPTCHA once the limit is reached exactly', () => {
    const timestamps = Array.from({ length: 50 }, (_, i) => new Date(now.getTime() - i * 60 * 1000));
    const decision = evaluateAnonymousDownloadRateLimit(timestamps, now, 50);
    expect(decision.allowed).toBe(false);
    expect(decision.requiresCaptcha).toBe(true);
    expect(decision.count).toBe(50);
  });

  it('requires CAPTCHA when over the limit', () => {
    const timestamps = Array.from({ length: 75 }, (_, i) => new Date(now.getTime() - i * 30 * 1000)); // all within the hour
    const decision = evaluateAnonymousDownloadRateLimit(timestamps, now, 50);
    expect(decision.allowed).toBe(false);
    expect(decision.requiresCaptcha).toBe(true);
    expect(decision.count).toBe(75);
  });

  it('"resets" naturally once old downloads age out of the window', () => {
    // 50 downloads exactly 2 hours ago: none count against the current window.
    const timestamps = Array.from({ length: 50 }, () => new Date(now.getTime() - 2 * RATE_LIMIT_WINDOW_MS));
    const decision = evaluateAnonymousDownloadRateLimit(timestamps, now, 50);
    expect(decision.allowed).toBe(true);
    expect(decision.count).toBe(0);
  });

  it('respects a different Admin-configured limit', () => {
    const timestamps = Array.from({ length: 5 }, (_, i) => new Date(now.getTime() - i * 1000));
    const decision = evaluateAnonymousDownloadRateLimit(timestamps, now, 5);
    expect(decision.allowed).toBe(false);
    expect(decision.requiresCaptcha).toBe(true);
  });
});
