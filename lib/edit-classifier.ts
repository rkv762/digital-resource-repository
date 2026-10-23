// FR-4.9: Admin/Reviewer may make MINOR edits (typo, tag, summary wording)
// directly, audit-logged but not re-routed through approval. SUBSTANTIVE
// edits (file replacement, Category/Subcategory/Access Tier change) must go
// through the same Approver sign-off as a new submission (FR-4.3/4.4), not
// be slipped past it.
//
// This classifier is deliberately conservative: any field it doesn't
// recognise as minor is treated as substantive, so an unexpected field
// never silently bypasses approval.

export interface ContentEditPatch {
  title?: string;
  summary?: string;
  functionalGroup?: string | null;
  externalUrl?: string;
  tags?: string[];
  module?: string;
  subcategoryId?: string | null;
  accessTier?: string;
  fileReplaced?: boolean; // caller sets this when a new ContentFile supersedes an existing one
}

const MINOR_FIELDS: Array<keyof ContentEditPatch> = ['title', 'summary', 'functionalGroup', 'externalUrl', 'tags'];

const SUBSTANTIVE_FIELDS: Array<keyof ContentEditPatch> = ['module', 'subcategoryId', 'accessTier'];

export type EditClassification = 'MINOR' | 'SUBSTANTIVE' | 'NO_OP';

export function classifyEdit(patch: ContentEditPatch): EditClassification {
  if (patch.fileReplaced) return 'SUBSTANTIVE';

  const touchedKeys = Object.keys(patch).filter(
    (k) => k !== 'fileReplaced' && patch[k as keyof ContentEditPatch] !== undefined,
  ) as Array<keyof ContentEditPatch>;

  if (touchedKeys.length === 0) return 'NO_OP';

  const touchesSubstantive = touchedKeys.some((k) => SUBSTANTIVE_FIELDS.includes(k));
  if (touchesSubstantive) return 'SUBSTANTIVE';

  const touchesOnlyKnownMinor = touchedKeys.every((k) => MINOR_FIELDS.includes(k));
  return touchesOnlyKnownMinor ? 'MINOR' : 'SUBSTANTIVE'; // unrecognised field -> fail safe
}

/** True when the edit may be applied directly by Admin/Reviewer without re-approval. */
export function isDirectlyEditable(patch: ContentEditPatch): boolean {
  const classification = classifyEdit(patch);
  return classification === 'MINOR' || classification === 'NO_OP';
}

/** True when the edit must be routed back through FR-4.3/4.4 approval. */
export function requiresApprovalRoute(patch: ContentEditPatch): boolean {
  return classifyEdit(patch) === 'SUBSTANTIVE';
}
