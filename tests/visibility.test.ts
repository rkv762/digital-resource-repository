import { describe, expect, it } from 'vitest';
import { canAccessRestrictedItem, canSeeAdminOnlyFields, canSeeFunctionalGroup, redactForViewer } from '../lib/visibility';

const baseItem = {
  accessTier: 'RESTRICTED' as const,
  jurisdictionOrDiscom: 'Maharashtra',
  ownerId: 'u1',
  designatedReviewerId: 'u2',
  designatedApproverId: 'u3',
  nextReviewDate: new Date('2027-01-01'),
  nextReviewDateCountersigned: true,
  functionalGroup: 'CYBERSECURITY' as const,
  title: 'A report',
};

describe('lib/visibility (FR-3.3)', () => {
  it('hides functional group from anonymous/public viewers', () => {
    expect(canSeeFunctionalGroup({ loginType: null })).toBe(false);
    expect(canSeeFunctionalGroup({ loginType: 'MEMBER' })).toBe(true);
  });

  it('restricts admin-only fields to privileged logins', () => {
    expect(canSeeAdminOnlyFields({ loginType: 'MEMBER' })).toBe(false);
    expect(canSeeAdminOnlyFields({ loginType: null })).toBe(false);
    expect(canSeeAdminOnlyFields({ loginType: 'ADMIN' })).toBe(true);
    expect(canSeeAdminOnlyFields({ loginType: 'REVIEWER' })).toBe(true);
    expect(canSeeAdminOnlyFields({ loginType: 'APPROVER' })).toBe(true);
  });

  it('redacts accessTier, jurisdiction and reviewer scheduling from public view', () => {
    const redacted = redactForViewer({ loginType: null }, baseItem);
    expect(redacted.accessTier).toBeUndefined();
    expect(redacted.jurisdictionOrDiscom).toBeUndefined();
    expect(redacted.ownerId).toBeUndefined();
    expect(redacted.nextReviewDate).toBeUndefined();
    expect(redacted.functionalGroup).toBeUndefined();
    expect(redacted.title).toBe('A report'); // unrelated fields pass through
  });

  it('shows functional group but not admin-only fields to a Member', () => {
    const redacted = redactForViewer({ loginType: 'MEMBER' }, baseItem);
    expect(redacted.functionalGroup).toBe('CYBERSECURITY');
    expect(redacted.accessTier).toBeUndefined();
    expect(redacted.nextReviewDate).toBeUndefined();
  });

  it('shows everything to Admin', () => {
    const redacted = redactForViewer({ loginType: 'ADMIN' }, baseItem);
    expect(redacted.accessTier).toBe('RESTRICTED');
    expect(redacted.functionalGroup).toBe('CYBERSECURITY');
    expect(redacted.nextReviewDate).toEqual(baseItem.nextReviewDate);
  });

  it('turns away anonymous visitors from RESTRICTED items but admits any logged-in login', () => {
    expect(canAccessRestrictedItem({ loginType: null }, 'RESTRICTED')).toBe(false);
    expect(canAccessRestrictedItem({ loginType: 'MEMBER' }, 'RESTRICTED')).toBe(true);
    expect(canAccessRestrictedItem({ loginType: null }, 'PUBLIC')).toBe(true);
  });
});
