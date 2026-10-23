import type { AccessTier, FunctionalGroup, LoginType, PublicTeaser } from '@prisma/client';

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

  // FR-13.2: a documented, narrow EXCEPTION to FR-3.3's general rule above —
  // an anonymous/public visitor DOES see Functional Group, but only on a
  // Public-tier item. `item.accessTier` may be undefined for a shape that
  // never carried it (e.g. a teaser row built elsewhere); in that case this
  // exception simply does not apply and the general FR-3.3 rule stands.
  const functionalGroupVisible =
    canSeeFunctionalGroup(viewer) || (item as { accessTier?: AccessTier }).accessTier === 'PUBLIC';
  if (!functionalGroupVisible) {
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

// ---------------------------------------------------------------------------
// FR-13.2/FR-13.3: the single chokepoint for what an anonymous/non-member
// visitor may see of a single ContentItem. This is distinct from
// visibleAccessTiersFor (which decides the *set* of tiers a listing query
// may include) and from canAccessRestrictedItem (which only answers
// "may this viewer open the file at all"): getPublicView decides, for a
// single already-known item, the full tri-state outcome FR-13.3 specifies:
//   - 'full'   — Public item (or any item to a logged-in viewer): every
//                FR-13.2 field, viewable/downloadable.
//   - 'teaser' — Restricted item with publicTeaser=YES, anonymous viewer:
//                title/Category/Subcategory/source organisation/year/summary
//                ONLY, with the "Available to member Discoms — log in" label;
//                never a file reference, filename, preview or download link.
//   - 'hidden' — Restricted item with publicTeaser=NO or UNSET, anonymous
//                viewer: invisible in every listing/search/count, exactly as
//                if it did not exist to that viewer.
// Every anonymous-reachable surface (search, item detail, newly-added, a
// future sitemap) must call this rather than re-deriving the tri-state rule.

export type PublicViewMode = 'full' | 'teaser' | 'hidden';

export interface PublicTeaserSourceItem {
  id: string;
  title: string;
  module: unknown;
  subcategoryId?: string | null;
  sourceOrganisationName: string;
  yearOfOriginalPublication: number;
  summary?: string | null;
  accessTier: AccessTier;
  publicTeaser: PublicTeaser;
  [key: string]: unknown;
}

export const PUBLIC_TEASER_LABEL = 'Available to member Discoms — log in';

/** Builds the strictly-limited teaser shape — title/Category/Subcategory/
 * source organisation/year/summary only. No file, filename, preview or
 * download reference is ever included, by construction (not by omission from
 * a larger object) — FR-13.3's "no file/preview/download-link/filename". */
export function buildTeaserView(item: PublicTeaserSourceItem) {
  return {
    id: item.id,
    title: item.title,
    module: item.module,
    subcategoryId: item.subcategoryId ?? null,
    sourceOrganisationName: item.sourceOrganisationName,
    yearOfOriginalPublication: item.yearOfOriginalPublication,
    summary: item.summary ?? null,
    isTeaser: true as const,
    teaserLabel: PUBLIC_TEASER_LABEL,
  };
}

export interface PublicViewResult<T> {
  mode: PublicViewMode;
  item: Partial<T> | ReturnType<typeof buildTeaserView> | null;
}

export function getPublicView<T extends PublicTeaserSourceItem>(
  item: T,
  viewer: Viewer,
): PublicViewResult<T> {
  // Any authenticated login (Member or privileged) is outside FR-13's
  // anonymous-visitor scope entirely — the existing FR-3.3 redaction rule
  // (redactForViewer) governs what they see, not this function.
  if (viewer.loginType !== null) {
    return { mode: 'full', item: redactForViewer(viewer, item as unknown as VisibilitySourceItem) as Partial<T> };
  }

  if (item.accessTier === 'PUBLIC') {
    return { mode: 'full', item: redactForViewer(viewer, item as unknown as VisibilitySourceItem) as Partial<T> };
  }

  // RESTRICTED + anonymous from here on.
  if (item.publicTeaser === 'YES') {
    return { mode: 'teaser', item: buildTeaserView(item) };
  }

  // publicTeaser === 'NO' or 'UNSET': fully invisible (FR-13.3).
  return { mode: 'hidden', item: null };
}
