import type { LoginType } from '@prisma/client';

// FR-2.4: custodial edits by Admin/Reviewer must never change
// sourceOrganisationName on a ContentItem. This helper is the single
// chokepoint every content-update path (built in a later phase) must call
// before persisting a patch, so attribution cannot silently drift.
//
// The ContentItem model/edit UI itself ships in a later phase; this helper
// is ready to be imported from there.

export interface AttributionGuardedFields {
  sourceOrganisationName: string;
}

/**
 * Strips (or rejects) any attempt by a custodial editor (Admin/Reviewer) to
 * change sourceOrganisationName. Member (the original submitter) and system
 * processes may set it; Admin/Reviewer edits are custodial, not authorial.
 *
 * @param editorLoginType  the login type performing the edit
 * @param original         the current persisted sourceOrganisationName
 * @param patch            the proposed partial update (may or may not include sourceOrganisationName)
 * @returns the patch with sourceOrganisationName forced back to `original`
 *          whenever the editor is Admin or Reviewer and attempted a change.
 */
export function enforceAttributionOnEdit<T extends Partial<AttributionGuardedFields>>(
  editorLoginType: LoginType,
  original: string,
  patch: T,
): T {
  const isCustodialEditor = editorLoginType === 'ADMIN' || editorLoginType === 'REVIEWER';

  if (!isCustodialEditor) {
    return patch;
  }

  if (patch.sourceOrganisationName !== undefined && patch.sourceOrganisationName !== original) {
    return { ...patch, sourceOrganisationName: original };
  }

  return patch;
}

/** True if the given patch would illegally reattribute the item (for audit/alerting). */
export function isAttributionViolation<T extends Partial<AttributionGuardedFields>>(
  editorLoginType: LoginType,
  original: string,
  patch: T,
): boolean {
  const isCustodialEditor = editorLoginType === 'ADMIN' || editorLoginType === 'REVIEWER';
  return (
    isCustodialEditor &&
    patch.sourceOrganisationName !== undefined &&
    patch.sourceOrganisationName !== original
  );
}
