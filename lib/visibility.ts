import type { AccessTier, FunctionalGroup, LoginType } from '@prisma/client';

// FR-3.3: Functional Group is visible to logged-in Members and privileged
// logins (Admin/Reviewer/Approver), never to anonymous/public viewers, and
// is editable only by Admin. Access Tier and jurisdiction/Discom are
// captured for administration but must NEVER be rendered to a Member or the
// public — only Admin/Reviewer/Approver may see them (Reviewer/Approver see
// them because they need the full record to do their job; they still never
// reach a Member-facing or public view).
//
// This is the single chokepoint every view that renders a ContentItem must
// call, because the rule is safety-critical and the same item gets
// rendered from many different screens (member queues, public search,
// admin queues, etc.) across this and later phases.

export type Viewer = { loginType: LoginType | null };

export interface AdminOnlyFields {
  accessTier: AccessTier;
  jurisdictionOrDiscom: string | null;
  ownerId: string | null;
  designatedReviewerId: string | null;
  designatedApproverId: string | null;
  nextReviewDate: Date | string | null;
  nextReviewDateCountersigned: boolean;
}

export interface MemberVisibleFields {
  functionalGroup: FunctionalGroup | null;
}

export type VisibilitySourceItem = AdminOnlyFields & MemberVisibleFields & Record<string, unknown>;

const PRIVILEGED_LOGIN_TYPES: LoginType[] = ['ADMIN', 'REVIEWER', 'APPROVER'];

/** True for any authenticated, non-Member privileged login (Admin/Reviewer/Approver). */
export function isPrivilegedViewer(viewer: Viewer): boolean {
  return viewer.loginType !== null && PRIVILEGED_LOGIN_TYPES.includes(viewer.loginType);
}

/** True for Admin/Reviewer/Approver OR a logged-in Member (anyone with a login). FR-3.3. */
export function canSeeFunctionalGroup(viewer: Viewer): boolean {
  return viewer.loginType !== null;
}

/** Only Admin may see Access Tier, jurisdiction, owner/reviewer/approver assignment and
 * the scheduled next-review date (FR-3.3, FR-3.7). Reviewer/Approver also need these to
 * do their job while the item is in their queue, so they are included here too — but a
 * Member or anonymous/public viewer never is. */
export function canSeeAdminOnlyFields(viewer: Viewer): boolean {
  return isPrivilegedViewer(viewer);
}

/**
 * Returns a copy of the item with every field a given viewer is not entitled
 * to see set to `undefined` (dropped on JSON serialisation). Use this on
 * every response that serialises a ContentItem, in every surface
 * (public, member, admin, reviewer, approver).
 */
export function redactForViewer<T extends VisibilitySourceItem>(
  viewer: Viewer,
  item: T,
): Partial<T> {
  const result: Partial<T> = { ...item };

  if (!canSeeFunctionalGroup(viewer)) {
    delete (result as Record<string, unknown>).functionalGroup;
  }

  if (!canSeeAdminOnlyFields(viewer)) {
    delete (result as Record<string, unknown>).accessTier;
    delete (result as Record<string, unknown>).jurisdictionOrDiscom;
    delete (result as Record<string, unknown>).ownerId;
    delete (result as Record<string, unknown>).designatedReviewerId;
    delete (result as Record<string, unknown>).designatedApproverId;
    delete (result as Record<string, unknown>).nextReviewDate;
    delete (result as Record<string, unknown>).nextReviewDateCountersigned;
  }

  return result;
}

/** True if a viewer with AccessTier=RESTRICTED should be refused the item entirely
 * (distinct from field redaction above — this governs whether the item is shown at all). */
export function canAccessRestrictedItem(viewer: Viewer, accessTier: AccessTier): boolean {
  if (accessTier === 'PUBLIC') return true;
  // RESTRICTED: any authenticated login (Member or privileged) may access it;
  // only anonymous/public visitors are turned away. The finer-grained
  // per-Discom restriction policy, if any, is FR-6/FR-13 territory.
  return viewer.loginType !== null;
}

/**
 * FR-6.6/FR-13.5: the access tiers a given viewer's listings/search results
 * may include at all (as opposed to canAccessRestrictedItem, which decides
 * a single already-known item). An anonymous/public viewer must never even
 * see a Restricted item's title in a listing; every search/browse/newly-
 * added query in FR-5/FR-6 should filter `accessTier: { in: visibleAccessTiersFor(viewer) }`
 * rather than re-deriving this list.
 */
export function visibleAccessTiersFor(viewer: Viewer): AccessTier[] {
  return viewer.loginType !== null ? ['PUBLIC', 'RESTRICTED'] : ['PUBLIC'];
}
