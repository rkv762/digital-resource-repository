import { prisma } from './prisma';
import { getAnonymousDownloadLimitPerHour } from './system-config';

// FR-13.7: rate-limit anonymous downloads per IP (default 50/hour,
// Admin-configurable via SystemConfig — see lib/system-config.ts), CAPTCHA
// required once the limit is reached. The pure counting/window logic below is
// kept free of Prisma so it's unit-testable without a live DB; the DB-backed
// wrapper (checkAnonymousDownloadRateLimit) just supplies real timestamps
// from AnonymousDownloadLog to it.

export const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
export const DEFAULT_ANONYMOUS_DOWNLOAD_LIMIT_PER_HOUR = 50;

export interface RateLimitDecision {
  allowed: boolean;
  requiresCaptcha: boolean;
  count: number;
  limit: number;
}

/** Only timestamps within the trailing 1-hour window (relative to `now`)
 * count — this is the "reset" behaviour: a download from over an hour ago
 * never counts against the current window, so the limit naturally rolls
 * forward rather than needing an explicit reset step. */
export function countWithinWindow(timestamps: Date[], now: Date): number {
  const cutoff = now.getTime() - RATE_LIMIT_WINDOW_MS;
  return timestamps.filter((t) => t.getTime() >= cutoff).length;
}

export function evaluateAnonymousDownloadRateLimit(
  timestamps: Date[],
  now: Date,
  limitPerHour: number,
): RateLimitDecision {
  const count = countWithinWindow(timestamps, now);
  return {
    allowed: count < limitPerHour,
    requiresCaptcha: count >= limitPerHour,
    count,
    limit: limitPerHour,
  };
}

/** DB-backed check for app/api/items/[id]/download/route.ts: loads this IP's
 * download timestamps from the last hour and the Admin-configured limit, then
 * defers to the pure function above. */
export async function checkAnonymousDownloadRateLimit(ipAddress: string, now: Date = new Date()): Promise<RateLimitDecision> {
  const limit = await getAnonymousDownloadLimitPerHour();
  const windowStart = new Date(now.getTime() - RATE_LIMIT_WINDOW_MS);
  const recent = await prisma.anonymousDownloadLog.findMany({
    where: { ipAddress, createdAt: { gte: windowStart } },
    select: { createdAt: true },
  });
  return evaluateAnonymousDownloadRateLimit(
    recent.map((r) => r.createdAt),
    now,
    limit,
  );
}

export async function recordAnonymousDownload(ipAddress: string, contentItemId: string): Promise<void> {
  await prisma.anonymousDownloadLog.create({ data: { ipAddress, contentItemId } });
}
