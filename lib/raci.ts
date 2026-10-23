import type { LoginType } from '@prisma/client';

// FR-12.2: "role-based reporting views aligned to a RACI matrix — each login
// sees only the administrative actions relevant to its role."
//
// IMPORTANT, documented assumption: the SRS references an external Inception
// Report RACI matrix that is not available in this build. The mapping below
// is a reasonable, explicit stand-in, not a transcription of that document —
// flagged here and in docs/implementation-status.md so a future engineer with
// access to the real RACI matrix can correct it without having to rediscover
// that this is where the decision lives.
//
// The mapping used:
//  - ADMIN is Accountable for the whole governance workflow and the system
//    generally (FR-2.6's "ITPED-internal workspace" principle extended to
//    reporting) -> sees every category, full stop.
//  - REVIEWER is Responsible only for the review stage of content governance
//    -> sees CONTENT_REVIEW actions (their own edits/forward/return
//    decisions), nothing else (not login/account/system-config history).
//  - APPROVER is Responsible only for the approval stage and the FR-4.7/
//    FR-10.1 review-date countersignature (an Approver-specific duty) -> sees
//    CONTENT_APPROVAL and REVIEW_SCHEDULE actions.
//  - MEMBER never reaches this view at all (Members are not Accountable/
//    Responsible for any administrative action) — the audit-log page itself
//    is gated to ADMIN/REVIEWER/APPROVER only, same as every other
//    privileged-only surface in this app.

export type AuditCategory =
  | 'SECURITY_LOGIN'
  | 'REGISTRATION_ACCOUNTS'
  | 'CONTENT_INTAKE'
  | 'CONTENT_REVIEW'
  | 'CONTENT_APPROVAL'
  | 'REVIEW_SCHEDULE'
  | 'SYSTEM_CONFIG'
  | 'MODULE_MANAGEMENT'
  | 'USAGE'
  | 'OTHER';

// Ordered: first matching prefix wins, so a more specific rule (e.g.
// content.reviewDate.*) must be listed before a broader one that could also
// match (there isn't one here, but the ordering is kept deliberate).
const CATEGORY_RULES: Array<[RegExp, AuditCategory]> = [
  [/^login\./, 'SECURITY_LOGIN'],
  [/^password_reset\./, 'SECURITY_LOGIN'],
  [/^registration\./, 'REGISTRATION_ACCOUNTS'],
  [/^account\./, 'REGISTRATION_ACCOUNTS'],
  [/^content\.reviewDate\./, 'REVIEW_SCHEDULE'],
  [/^content\.reassessed\./, 'REVIEW_SCHEDULE'],
  [/^content\.draft\./, 'CONTENT_INTAKE'],
  [/^content\.submitted$/, 'CONTENT_INTAKE'],
  [/^content\.admin\./, 'CONTENT_INTAKE'],
  [/^content\.review\./, 'CONTENT_REVIEW'],
  [/^content\.reviewer\./, 'CONTENT_REVIEW'],
  [/^content\.minorEdit$/, 'CONTENT_REVIEW'],
  [/^content\.substantiveEdit$/, 'CONTENT_REVIEW'],
  [/^content\.approval\./, 'CONTENT_APPROVAL'],
  [/^content\.approver\./, 'CONTENT_APPROVAL'],
  [/^content\.download$/, 'USAGE'],
  [/^content\.view$/, 'USAGE'],
  [/^(discom|subcategory|fileLimits|functionalGroups|search-synonym)\./, 'SYSTEM_CONFIG'],
  [/^(gallery|experts|goToDiscomPartner)\./, 'MODULE_MANAGEMENT'],
];

export function categorizeAuditAction(action: string): AuditCategory {
  for (const [pattern, category] of CATEGORY_RULES) {
    if (pattern.test(action)) return category;
  }
  return 'OTHER';
}

type RaciRole = Extract<LoginType, 'ADMIN' | 'REVIEWER' | 'APPROVER'>;

const ROLE_VISIBLE_CATEGORIES: Record<RaciRole, AuditCategory[] | 'ALL'> = {
  ADMIN: 'ALL',
  REVIEWER: ['CONTENT_REVIEW'],
  APPROVER: ['CONTENT_APPROVAL', 'REVIEW_SCHEDULE'],
};

/** Whether a Reviewer/Approver/Admin login may see a given AuditEvent action
 * in the FR-12.2 role-scoped reporting view. A MEMBER should never call this
 * (the audit-log route/page is gated to privileged logins only) — passing one
 * here returns false for everything, fail-safe. */
export function isAuditEventVisibleToRole(action: string, loginType: LoginType): boolean {
  if (loginType !== 'ADMIN' && loginType !== 'REVIEWER' && loginType !== 'APPROVER') return false;
  const allowed = ROLE_VISIBLE_CATEGORIES[loginType];
  if (allowed === 'ALL') return true;
  return allowed.includes(categorizeAuditAction(action));
}

export function filterAuditEventsForRole<T extends { action: string }>(events: T[], loginType: LoginType): T[] {
  return events.filter((e) => isAuditEventVisibleToRole(e.action, loginType));
}
