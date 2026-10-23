import { describe, expect, it } from 'vitest';
import {
  canFlagAidaEndorsedCandidate,
  canConfirmAidaEndorsed,
  assertCanFlagAidaEndorsedCandidate,
  assertCanConfirmAidaEndorsed,
  AidaEndorsementAuthorizationError,
  AIDA_ENDORSED_DISCLAIMER,
} from '../lib/aida-endorsement';

// FR-9.1/FR-9.2: only Approver confirms AIDA Endorsed; Reviewer/Admin may
// flag a candidate, which is advisory only.
describe('lib/aida-endorsement (FR-9.1, FR-9.2, FR-9.3)', () => {
  it('Reviewer and Admin may flag a candidate; Approver and Member may not', () => {
    expect(canFlagAidaEndorsedCandidate('REVIEWER')).toBe(true);
    expect(canFlagAidaEndorsedCandidate('ADMIN')).toBe(true);
    expect(canFlagAidaEndorsedCandidate('APPROVER')).toBe(false);
    expect(canFlagAidaEndorsedCandidate('MEMBER')).toBe(false);
  });

  it('only Approver may confirm the actual AIDA Endorsed designation', () => {
    expect(canConfirmAidaEndorsed('APPROVER')).toBe(true);
    expect(canConfirmAidaEndorsed('ADMIN')).toBe(false);
    expect(canConfirmAidaEndorsed('REVIEWER')).toBe(false);
    expect(canConfirmAidaEndorsed('MEMBER')).toBe(false);
  });

  it('assertCanConfirmAidaEndorsed throws for anyone but Approver', () => {
    expect(() => assertCanConfirmAidaEndorsed('REVIEWER')).toThrow(AidaEndorsementAuthorizationError);
    expect(() => assertCanConfirmAidaEndorsed('APPROVER')).not.toThrow();
  });

  it('assertCanFlagAidaEndorsedCandidate throws for Approver (confirm is their separate, later step)', () => {
    expect(() => assertCanFlagAidaEndorsedCandidate('APPROVER')).toThrow(AidaEndorsementAuthorizationError);
    expect(() => assertCanFlagAidaEndorsedCandidate('REVIEWER')).not.toThrow();
  });

  it('FR-9.3: the fixed disclaimer text covers all three required points', () => {
    expect(AIDA_ENDORSED_DISCLAIMER).toMatch(/at the time of designation/);
    expect(AIDA_ENDORSED_DISCLAIMER).toMatch(/not a guarantee of continued accuracy/);
    expect(AIDA_ENDORSED_DISCLAIMER).toMatch(/guarantee of outcomes if replicated/);
    expect(AIDA_ENDORSED_DISCLAIMER).toMatch(/not .* an endorsement of any named vendor/);
  });
});
