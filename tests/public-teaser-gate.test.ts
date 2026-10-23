import { describe, expect, it } from 'vitest';
import { assertPublicTeaserSetBeforeForward, PublicTeaserRequiredError } from '../lib/public-teaser-gate';

// FR-13.4: a Restricted item must have publicTeaser set (YES/NO) before it
// can be forwarded to the Approver — a hard gate, not just a UI nudge.
describe('lib/public-teaser-gate#assertPublicTeaserSetBeforeForward (FR-13.4)', () => {
  it('throws for a RESTRICTED item still UNSET', () => {
    expect(() => assertPublicTeaserSetBeforeForward({ accessTier: 'RESTRICTED', publicTeaser: 'UNSET' })).toThrow(
      PublicTeaserRequiredError,
    );
  });

  it('allows a RESTRICTED item with publicTeaser=YES', () => {
    expect(() => assertPublicTeaserSetBeforeForward({ accessTier: 'RESTRICTED', publicTeaser: 'YES' })).not.toThrow();
  });

  it('allows a RESTRICTED item with publicTeaser=NO', () => {
    expect(() => assertPublicTeaserSetBeforeForward({ accessTier: 'RESTRICTED', publicTeaser: 'NO' })).not.toThrow();
  });

  it('never blocks a PUBLIC item, regardless of publicTeaser (the field is meaningless for Public)', () => {
    expect(() => assertPublicTeaserSetBeforeForward({ accessTier: 'PUBLIC', publicTeaser: 'UNSET' })).not.toThrow();
  });
});
