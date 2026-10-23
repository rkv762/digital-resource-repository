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
  { prefix: '/admin', allowed: ['ADMIN'] },
  { prefix: '/reviewer', allowed: ['REVIEWER', 'ADMIN'] },
  { prefix: '/approver', allowed: ['APPROVER'] },
  // FR-4.1: only a Member submits new content directly.
  { prefix: '/submit', allowed: ['MEMBER'] },
  // FR-3/FR-4/FR-10 content API: every login type has some legitimate action
  // here (Member submits/views own items, Admin/Reviewer/Approver drive the
  // workflow); each route handler narrows further by action.
  { prefix: '/api/content', allowed: ['MEMBER', 'ADMIN', 'REVIEWER', 'APPROVER'] },
];

export function roleGuardForPath(pathname: string) {
  return ROUTE_ROLE_GUARDS.find((guard) => pathname.startsWith(guard.prefix));
}
