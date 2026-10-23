import { describe, expect, it } from 'vitest';
import { assertFinancialInterestDeclared, FinancialInterestNotDeclaredError } from '../lib/gallery-financial-interest';

// FR-7.7: hard gate, not a UI checkbox — blocked until the persisted
// boolean says true, regardless of what the request body claims.
describe('lib/gallery-financial-interest (FR-7.7)', () => {
  it('blocks a Reviewer action until their own declaration is recorded', () => {
    expect(() =>
      assertFinancialInterestDeclared('REVIEWER', { financialInterestDeclaredByReviewer: false, financialInterestDeclaredByApprover: false }),
    ).toThrow(FinancialInterestNotDeclaredError);
  });

  it('allows a Reviewer action once their declaration is recorded', () => {
    expect(() =>
      assertFinancialInterestDeclared('REVIEWER', { financialInterestDeclaredByReviewer: true, financialInterestDeclaredByApprover: false }),
    ).not.toThrow();
  });

  it('blocks an Approver action until their own (separate) declaration is recorded, even if the Reviewer already declared', () => {
    expect(() =>
      assertFinancialInterestDeclared('APPROVER', { financialInterestDeclaredByReviewer: true, financialInterestDeclaredByApprover: false }),
    ).toThrow(FinancialInterestNotDeclaredError);
  });

  it('does not gate Admin or Member actions (FR-7.7 names Reviewer and Approver specifically)', () => {
    const listing = { financialInterestDeclaredByReviewer: false, financialInterestDeclaredByApprover: false };
    expect(() => assertFinancialInterestDeclared('ADMIN', listing)).not.toThrow();
    expect(() => assertFinancialInterestDeclared('MEMBER', listing)).not.toThrow();
  });
});
