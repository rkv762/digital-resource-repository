// SRS 5.3 (Security): "beyond the existing anonymous-download limiter
// (FR-13.7), blunt brute-force/enumeration" on the auth endpoints. This is a
// general-purpose, reusable rate limiter keyed by IP address and/or account
// identifier, deliberately separate from lib/lockout.ts (FR-1.7's per-account
// 5-failed-attempts/15-minute lock): lockout only engages after real failed
// *password* attempts against a *known* account, so by itself it does nothing
// to slow a single actor hammering /api/auth/register or
// /api/auth/reset-password/request with many different, possibly
// non-existent, account identifiers (account enumeration / registration
// spam) — this module closes that gap.
//
// Mirrors lib/anonymous-rate-limit.ts's shape on purpose: a pure,
// Prisma-free counting function (unit-testable without a live DB) plus a
// thin DB-backed wrapper. The DB-backed half uses the new, additive
// AuthRateLimitLog table (prisma/schema.prisma) rather than piggy-backing on
// AuditEvent, because an attempt must be counted here regardless of whether
// the request goes on to produce an AuditEvent row (e.g. a malformed body
// never reaches the point an AuditEvent is written, but it is still an
// "attempt" for rate-limiting purposes).

import { prisma } from './prisma';

export interface RateLimitRule {
  windowMs: number;
  limit: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
  count: number;
  limit: number;
}

/** Pure window-counting logic, identical shape to
 * lib/anonymous-rate-limit.ts#countWithinWindow — kept separate (not
 * imported from there) since the two limiters are conceptually independent
 * and must stay that way even if one is later retuned without affecting the
 * other. */
export function countWithinWindow(timestamps: Date[], now: Date, windowMs: number): number {
  const cutoff = now.getTime() - windowMs;
  return timestamps.filter((t) => t.getTime() >= cutoff).length;
}

export function evaluateRateLimit(timestamps: Date[], now: Date, rule: RateLimitRule): RateLimitDecision {
  const count = countWithinWindow(timestamps, now, rule.windowMs);
  return {
    allowed: count < rule.limit,
    retryAfterSeconds: Math.ceil(rule.windowMs / 1000),
    count,
    limit: rule.limit,
  };
}

/** Named rules for the auth endpoints this phase hardens. Deliberately
 * looser than lib/lockout.ts's 5-attempts/15-min account lock (which still
 * applies on top of this for a *known* account's password attempts) — this
 * layer's job is to blunt high-volume automated abuse across many distinct
 * identifiers/IPs, not to replace the existing per-account lock. */
export const AUTH_RATE_LIMIT_RULES: Record<string, RateLimitRule> = {
  'login:ip': { windowMs: 15 * 60_000, limit: 30 },
  'login:account': { windowMs: 15 * 60_000, limit: 10 },
  'register:ip': { windowMs: 60 * 60_000, limit: 10 },
  'reset:ip': { windowMs: 60 * 60_000, limit: 10 },
  'reset:account': { windowMs: 60 * 60_000, limit: 5 },
};

/** Checks every given bucket key against its named rule; blocked if ANY
 * bucket has already reached its limit (e.g. the IP bucket for a login
 * attempt, independently of the account bucket). Buckets that don't exist
 * yet naturally have a count of 0. */
export async function checkRateLimit(
  buckets: Array<{ key: string; rule: keyof typeof AUTH_RATE_LIMIT_RULES }>,
  now: Date = new Date(),
): Promise<RateLimitDecision> {
  let worst: RateLimitDecision = { allowed: true, retryAfterSeconds: 0, count: 0, limit: Infinity };

  for (const { key, rule: ruleName } of buckets) {
    // Safe: `ruleName` is typed as `keyof typeof AUTH_RATE_LIMIT_RULES`, so
    // this lookup always exists; the assertion is only needed because
    // noUncheckedIndexedAccess otherwise widens it to `| undefined`.
    const rule: RateLimitRule = AUTH_RATE_LIMIT_RULES[ruleName]!;
    const windowStart = new Date(now.getTime() - rule.windowMs);
    const rows = await prisma.authRateLimitLog.findMany({
      where: { bucket: key, createdAt: { gte: windowStart } },
      select: { createdAt: true },
    });
    const decision = evaluateRateLimit(
      rows.map((r) => r.createdAt),
      now,
      rule,
    );
    if (!decision.allowed) return decision;
    if (decision.count > worst.count) worst = decision;
  }
  return worst.limit === Infinity ? { allowed: true, retryAfterSeconds: 0, count: 0, limit: 0 } : worst;
}

/** Records one attempt row per bucket. Call this once per inbound request,
 * regardless of whether the request ultimately succeeds or fails — the
 * limiter counts attempts, not failures (that distinction belongs to
 * lib/lockout.ts for the account-password case). */
export async function recordRateLimitAttempt(
  buckets: Array<{ key: string; rule: keyof typeof AUTH_RATE_LIMIT_RULES }>,
): Promise<void> {
  if (buckets.length === 0) return;
  await prisma.authRateLimitLog.createMany({
    data: buckets.map((b) => ({ bucket: b.key })),
  });
}

/** Convenience: build the standard ip/account bucket pair for a named
 * endpoint ("login" | "register" | "reset"). `account` is omitted for an
 * endpoint with no natural account key (e.g. register has no existing
 * account yet to key on until FR-1.6's domain check — IP-only there). */
export function authRateLimitBuckets(
  endpoint: 'login' | 'register' | 'reset',
  ipAddress: string | null | undefined,
  account?: string | null,
): Array<{ key: string; rule: keyof typeof AUTH_RATE_LIMIT_RULES }> {
  const ip = ipAddress ?? 'unknown';
  const buckets: Array<{ key: string; rule: keyof typeof AUTH_RATE_LIMIT_RULES }> = [
    { key: `${endpoint}:ip:${ip}`, rule: `${endpoint === 'register' ? 'register' : endpoint}:ip` as keyof typeof AUTH_RATE_LIMIT_RULES },
  ];
  if (account && endpoint !== 'register') {
    buckets.push({ key: `${endpoint}:account:${account.toLowerCase()}`, rule: `${endpoint}:account` as keyof typeof AUTH_RATE_LIMIT_RULES });
  }
  return buckets;
}
