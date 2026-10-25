import type { AccessTier, WorkflowState } from '@prisma/client';
import { canAccessRestrictedItem, type Viewer } from './visibility';

// FR-6.6/FR-6.4: the single chokepoint for "may this viewer download or
// stream this file right now" — reuses lib/visibility.ts#canAccessRestrictedItem
// (the FR-3.3/FR-13 access-tier rule) rather than re-deciding it, and adds
// the two checks that are specific to serving bytes rather than metadata:
// the item must actually be published (a draft/under-review file is never
// servable, whatever the requester's role) and its latest file must have
// cleared the FR-3.11 malware scan.

export interface DownloadableItem {
  state: WorkflowState;
  accessTier: AccessTier;
}

export interface DownloadableFile {
  scanStatus: string; // PENDING | CLEAN | INFECTED | QUARANTINED
}

export type DownloadDecision =
  | { allowed: true }
  | { allowed: false; reason: 'NOT_PUBLISHED' | 'ACCESS_DENIED' | 'FILE_NOT_CLEAN' };

export function canDownloadOrStream(
  viewer: Viewer,
  item: DownloadableItem,
  file: DownloadableFile,
): DownloadDecision {
  if (item.state !== 'PUBLISHED') {
    return { allowed: false, reason: 'NOT_PUBLISHED' };
  }
  if (!canAccessRestrictedItem(viewer, item.accessTier)) {
    return { allowed: false, reason: 'ACCESS_DENIED' };
  }
  if (file.scanStatus !== 'CLEAN') {
    return { allowed: false, reason: 'FILE_NOT_CLEAN' };
  }
  return { allowed: true };
}

/**
 * FR-4.2/4.3/4.4: separate chokepoint for Admin/Reviewer/Approver needing
 * to actually open a file that's still IN the governance workflow (DRAFT
 * through PENDING_APPROVAL) — canDownloadOrStream above deliberately
 * refuses anything not yet PUBLISHED, which is correct for the public-
 * facing download/stream routes but left reviewers with no way to look at
 * a submission before deciding on it. Confirmed as a real, reported gap:
 * every queue page showed a filename (and the Admin one even showed "scan:
 * CLEAN") but there was no route that would ever serve the bytes before
 * publish. Deliberately NOT folded into canDownloadOrStream itself — the
 * two have different audiences and different rules (no access-tier check
 * here; any of the three privileged roles may preview any item in the
 * workflow, since reviewing it is their job) and conflating them risked
 * accidentally widening the public-facing one instead.
 */
export function canPrivilegedUserPreviewFile(
  loginType: string | null,
  file: DownloadableFile,
): DownloadDecision {
  if (loginType !== 'ADMIN' && loginType !== 'REVIEWER' && loginType !== 'APPROVER') {
    return { allowed: false, reason: 'ACCESS_DENIED' };
  }
  if (file.scanStatus !== 'CLEAN') {
    return { allowed: false, reason: 'FILE_NOT_CLEAN' };
  }
  return { allowed: true };
}
