import type { AccessTier, PublicTeaser } from '@prisma/client';

// FR-13.4: "the Reviewer must set the publicTeaser flag (Yes/No) before
// forwarding a Restricted item to the Approver; there is no default." This is
// a HARD gate on the UNDER_REVIEW -> PENDING_APPROVAL transition, not merely
// a UI nudge — the reviewer-action route must call this before attempting
// the transition, so a direct API call (bypassing whatever the UI nudges)
// cannot slip an UNSET Restricted item past this stage. Mirrors the same
// pattern as FR-7.7's hard gate (lib/gallery-financial-interest.ts).
export class PublicTeaserRequiredError extends Error {
  constructor() {
    super(
      'publicTeaser must be set to YES or NO on a Restricted item before it can be forwarded to the Approver (FR-13.4).',
    );
    this.name = 'PublicTeaserRequiredError';
  }
}

export function assertPublicTeaserSetBeforeForward(item: {
  accessTier: AccessTier;
  publicTeaser: PublicTeaser;
}): void {
  // Public items have no teaser concept at all (FR-13.4 only applies to
  // Restricted items) — only a Restricted item still UNSET is blocked.
  if (item.accessTier === 'RESTRICTED' && item.publicTeaser === 'UNSET') {
    throw new PublicTeaserRequiredError();
  }
}
