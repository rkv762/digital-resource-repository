import type { LoginType } from '@prisma/client';

// Permission matrix keyed by LoginType (FR-2.1, FR-2.4, FR-2.6).
//
// FR-2.4: Admin and Reviewer have equivalent edit rights over content and
// tags. Only Approver can finalize/apply AIDA Endorsed/countersign review
// dates. Attribution integrity (never reattributing to Admin/Reviewer) is
// enforced separately in lib/attribution.ts, not here.
//
// FR-2.6: the ITPED-internal workspace is Admin-only and never reachable by
// any other login type.

export type Permission =
  | 'content.edit' // edit content/tags (Admin, Reviewer)
  | 'content.finalizeApproval' // record final approval (Approver only)
  | 'content.applyAidaEndorsed' // apply AIDA Endorsed designation (Approver only)
  | 'content.countersignReviewDate' // countersign a review-date change (Approver only)
  | 'content.review' // move an item through review (Reviewer)
  | 'content.submit' // submit new content (Member)
  | 'admin.manageAccounts' // create/deactivate/reassign privileged accounts
  | 'admin.manageDiscoms' // maintain the recognised-Discom master list
  | 'admin.verifyRegistrations' // verify/activate Member registrations
  | 'admin.internalWorkspace' // ITPED-internal workspace (FR-2.6)
  | 'admin.configureSystem'; // SystemConfig (e.g. sixth-device policy)

const MATRIX: Record<LoginType, Permission[]> = {
  MEMBER: ['content.submit'],
  ADMIN: [
    'content.edit',
    'admin.manageAccounts',
    'admin.manageDiscoms',
    'admin.verifyRegistrations',
    'admin.internalWorkspace',
    'admin.configureSystem',
  ],
  REVIEWER: ['content.edit', 'content.review'],
  APPROVER: [
    'content.edit',
    'content.finalizeApproval',
    'content.applyAidaEndorsed',
    'content.countersignReviewDate',
  ],
};

export function hasPermission(loginType: LoginType, permission: Permission): boolean {
  return MATRIX[loginType]?.includes(permission) ?? false;
}

export function requireRole(loginType: LoginType, allowed: LoginType | LoginType[]): boolean {
  const list = Array.isArray(allowed) ? allowed : [allowed];
  return list.includes(loginType);
}

export function requireAnyRole(loginType: LoginType, allowed: LoginType[]): boolean {
  return requireRole(loginType, allowed);
}

export function requirePermission(loginType: LoginType, permission: Permission): boolean {
  return hasPermission(loginType, permission);
}

// Route-prefix protection used by middleware.ts. Longest/most-specific
// prefix should be checked first by callers (middleware does this).
export const ROUTE_ROLE_GUARDS: Array<{ prefix: string; allowed: LoginType[] }> = [
  { prefix: '/admin/internal', allowed: ['ADMIN'] }, // FR-2.6: never linked, Admin-only
  // FR-7.8/FR-9.4: Gallery qualifying criteria / AIDA Endorsed criteria are
  // Admin-editable guidance, but Reviewer/Approver must also be able to GET
  // (not PUT — the handler itself narrows that) and see the same guidance at
  // decision time; listed ahead of the general '/admin' ADMIN-only guard
  // below since roleGuardForPath takes the first matching prefix.
  { prefix: '/admin/system-config/gallery-criteria', allowed: ['ADMIN', 'REVIEWER', 'APPROVER'] },
  { prefix: '/admin/system-config/aida-criteria', allowed: ['ADMIN', 'REVIEWER', 'APPROVER'] },
  // FR-12.2: role-based reporting view — Reviewer/Approver each see their own
  // RACI-scoped slice (lib/raci.ts), Admin sees everything; listed ahead of
  // the general '/admin' Admin-only guard below for the same reason as the
  // two system-config exceptions above. No separate '/api/admin/audit-log'
  // entry is needed (or reachable, per the '/content' comment further down)
  // — '/api/admin/audit-log' strips to '/admin/audit-log', which this one
  // already matches.
  { prefix: '/admin/audit-log', allowed: ['ADMIN', 'REVIEWER', 'APPROVER'] },
  { prefix: '/admin', allowed: ['ADMIN'] },
  { prefix: '/reviewer', allowed: ['REVIEWER', 'ADMIN'] },
  { prefix: '/approver', allowed: ['APPROVER'] },
  // FR-4.1: only a Member submits new content directly.
  { prefix: '/submit', allowed: ['MEMBER'] },
  // FR-3/FR-4/FR-10 content API: every login type has some legitimate action
  // here (Member submits/views own items, Admin/Reviewer/Approver drive the
  // workflow); each route handler narrows further by action.
  //
  // IMPORTANT: middleware.ts strips the leading "/api" off an API pathname
  // before calling roleGuardForPath, precisely so ONE prefix below (e.g.
  // '/admin') covers both a page ('/admin/...') and its API routes
  // ('/api/admin/...'). A prefix written here WITH an explicit '/api/' part
  // (e.g. the former '/api/content' entry) can therefore never match
  // anything — '/api/content' becomes '/content' before this list is ever
  // consulted. This '/content' entry (no '/api') is the one that actually
  // has to exist, since there's no bare '/content' *page* to have already
  // supplied it the way '/gallery' etc. do below.
  { prefix: '/content', allowed: ['MEMBER', 'ADMIN', 'REVIEWER', 'APPROVER'] },
  // FR-7.9/FR-8.5/FR-8.8/FR-13.6: the Tech Gallery, Experts and Go-To Discom
  // Partner modules are visible ONLY to authenticated Member and privileged
  // logins — never an anonymous visitor, including by guessing a direct URL
  // (listing, detail, file/stream, or API route). This is the single shared
  // guard for every page and its API routes in all three modules (the same
  // '/api'-stripping as the '/content' entry above means '/gallery' alone
  // already covers '/api/gallery/...' too — no separate '/api/gallery'
  // entry needed or reachable). See lib/member-only-gate.ts for the
  // matching in-handler check (defense in depth for server components that
  // don't go through middleware, and for documentation/tests).
  { prefix: '/gallery', allowed: ['MEMBER', 'ADMIN', 'REVIEWER', 'APPROVER'] },
  { prefix: '/experts', allowed: ['MEMBER', 'ADMIN', 'REVIEWER', 'APPROVER'] },
  { prefix: '/go-to-discom-partner', allowed: ['MEMBER', 'ADMIN', 'REVIEWER', 'APPROVER'] },
];

export function roleGuardForPath(pathname: string) {
  return ROUTE_ROLE_GUARDS.find((guard) => pathname.startsWith(guard.prefix));
}
