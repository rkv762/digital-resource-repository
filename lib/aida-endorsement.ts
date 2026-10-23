import type { LoginType } from '@prisma/client';

// FR-9.1/FR-9.2: "AIDA Endorsed" (the final designation) is settable only by
// Approver. A Reviewer may flag a submission as a *candidate*; only the
// Approver can confirm a candidate into the real designation, and the
// Approver may equally publish without it even if a Reviewer flagged it (the
// candidate flag is advisory, never binding).

export function canFlagAidaEndorsedCandidate(loginType: LoginType): boolean {
  // FR-2.4: Reviewer and Admin share edit rights; Admin may also flag the
  // candidate on a Reviewer's behalf (e.g. when standing in), consistent
  // with how every other Reviewer-stage action in this codebase treats Admin
  // as equivalent per FR-2.4. Only the confirm step below is Approver-only.
  return loginType === 'REVIEWER' || loginType === 'ADMIN';
}

export function canConfirmAidaEndorsed(loginType: LoginType): boolean {
  return loginType === 'APPROVER';
}

export class AidaEndorsementAuthorizationError extends Error {
  constructor(action: 'flag-candidate' | 'confirm', loginType: LoginType) {
    super(`${loginType} may not ${action === 'flag-candidate' ? 'flag an AIDA Endorsed candidate' : 'confirm AIDA Endorsed status'}.`);
    this.name = 'AidaEndorsementAuthorizationError';
  }
}

export function assertCanFlagAidaEndorsedCandidate(loginType: LoginType): void {
  if (!canFlagAidaEndorsedCandidate(loginType)) {
    throw new AidaEndorsementAuthorizationError('flag-candidate', loginType);
  }
}

export function assertCanConfirmAidaEndorsed(loginType: LoginType): void {
  if (!canConfirmAidaEndorsed(loginType)) {
    throw new AidaEndorsementAuthorizationError('confirm', loginType);
  }
}

// FR-9.3: the exact fixed wording required wherever the tag appears.
export const AIDA_ENDORSED_DISCLAIMER =
  'This tag denotes satisfaction of AIDA’s criteria at the time of designation. It is not a guarantee of continued accuracy, a guarantee of outcomes if replicated, or an endorsement of any named vendor.';
