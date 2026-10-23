import { describe, expect, it } from 'vitest';
import { enforceAttributionOnEdit, isAttributionViolation } from '../lib/attribution';

describe('custodial-edit attribution guard (FR-2.4)', () => {
  it('leaves sourceOrganisationName untouched for Admin edits that do not touch it', () => {
    const patch = enforceAttributionOnEdit('ADMIN', 'Discom A', { title: 'Updated title' } as any);
    expect(patch).toEqual({ title: 'Updated title' });
  });

  it('reverts an Admin attempt to change sourceOrganisationName', () => {
    const patch = enforceAttributionOnEdit('ADMIN', 'Discom A', {
      sourceOrganisationName: 'ITPED',
    });
    expect(patch.sourceOrganisationName).toBe('Discom A');
  });

  it('reverts a Reviewer attempt to change sourceOrganisationName', () => {
    const patch = enforceAttributionOnEdit('REVIEWER', 'Discom A', {
      sourceOrganisationName: 'Reviewer Org',
    });
    expect(patch.sourceOrganisationName).toBe('Discom A');
  });

  it('allows Member (original submitter) to set sourceOrganisationName', () => {
    const patch = enforceAttributionOnEdit('MEMBER', 'Discom A', {
      sourceOrganisationName: 'Discom A (corrected)',
    });
    expect(patch.sourceOrganisationName).toBe('Discom A (corrected)');
  });

  it('flags an Admin/Reviewer reattribution attempt as a violation', () => {
    expect(isAttributionViolation('ADMIN', 'Discom A', { sourceOrganisationName: 'ITPED' })).toBe(true);
    expect(isAttributionViolation('REVIEWER', 'Discom A', { sourceOrganisationName: 'ITPED' })).toBe(true);
  });

  it('does not flag a no-op or Member edit as a violation', () => {
    expect(isAttributionViolation('ADMIN', 'Discom A', { title: 'x' } as any)).toBe(false);
    expect(isAttributionViolation('MEMBER', 'Discom A', { sourceOrganisationName: 'Discom A v2' })).toBe(false);
  });
});
