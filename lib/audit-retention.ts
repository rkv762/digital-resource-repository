// FR-12.1: AuditEvent is retained >= 3 years; only the most recent 180 days
// need to be searchable online (app/admin/audit-log/page.tsx enforces the
// 180-day search window; this module documents and guards the 3-year floor).
//
// This module intentionally never deletes anything itself — it is the single
// place a future purge/archival job MUST consult before removing any
// AuditEvent row, so "accidentally delete audit history early" fails loudly
// rather than silently. No worker job in this codebase actually deletes
// AuditEvent rows; lib/jobs/weekly-audit-retention-report.ts only reports how many rows
// have crossed the 3-year mark and are eligible for archival to cold storage,
// which is an operational decision outside this app's scope.

export const AUDIT_RETENTION_YEARS = 3;
export const AUDIT_SEARCHABLE_ONLINE_DAYS = 180;

export function retentionCutoffDate(now: Date = new Date()): Date {
  const d = new Date(now);
  d.setFullYear(d.getFullYear() - AUDIT_RETENTION_YEARS);
  return d;
}

export function searchableWindowStart(now: Date = new Date()): Date {
  const d = new Date(now);
  d.setDate(d.getDate() - AUDIT_SEARCHABLE_ONLINE_DAYS);
  return d;
}

/** True once an AuditEvent has passed the 3-year retention floor and MAY be
 * archived/purged by an out-of-band process. Never true for anything newer. */
export function isEligibleForArchival(createdAt: Date, now: Date = new Date()): boolean {
  return createdAt.getTime() < retentionCutoffDate(now).getTime();
}

export class AuditRetentionViolationError extends Error {
  constructor() {
    super('Refusing to delete an AuditEvent younger than the 3-year retention minimum (FR-12.1).');
    this.name = 'AuditRetentionViolationError';
  }
}

/** The single chokepoint any future delete/purge code must call first. */
export function assertEligibleForDeletion(createdAt: Date, now: Date = new Date()): void {
  if (!isEligibleForArchival(createdAt, now)) {
    throw new AuditRetentionViolationError();
  }
}

/** True when a date falls within the FR-12.1 "most recent 180 days" online
 * search window — app/admin/audit-log/page.tsx's default range, and the hard
 * upper bound app/api/admin/audit-log/route.ts clamps a requested date range to. */
export function isWithinSearchableWindow(date: Date, now: Date = new Date()): boolean {
  return date.getTime() >= searchableWindowStart(now).getTime() && date.getTime() <= now.getTime();
}

/** Clamps a caller-requested [from, to] range to the 180-day online-searchable
 * window, never silently expanding it — the 3-year archive beyond that is
 * explicitly "retained", not "online-searchable" (FR-12.1's own distinction). */
export function clampToSearchableWindow(
  from: Date | null,
  to: Date | null,
  now: Date = new Date(),
): { from: Date; to: Date } {
  const windowStart = searchableWindowStart(now);
  const effectiveFrom = from && from.getTime() > windowStart.getTime() ? from : windowStart;
  const effectiveTo = to && to.getTime() < now.getTime() ? to : now;
  return { from: effectiveFrom, to: effectiveTo };
}
