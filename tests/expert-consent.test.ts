import { describe, expect, it } from 'vitest';
import { redactExpertProfileForViewer, isConsentWithdrawn, type ExpertProfileLike } from '../lib/expert-consent';

function baseProfile(overrides: Partial<ExpertProfileLike> = {}): ExpertProfileLike {
  return {
    id: 'expert-1',
    name: 'Jane Doe',
    presentOrganisation: 'ACME Discom',
    isDiscomOrganisation: true,
    yearsOfExperience: 12,
    email: 'jane@example.com',
    areasOfExpertise: ['Asset Operations'],
    supportingCredentials: 'PhD',
    consentFields: ['name', 'presentOrganisation'],
    state: 'PUBLISHED',
    underUpdate: false,
    consentWithdrawnAt: null,
    ...overrides,
  };
}

describe('lib/expert-consent (FR-8.2, FR-8.3, FR-8.6)', () => {
  it('only exposes fields the expert consented to display', () => {
    const redacted = redactExpertProfileForViewer(baseProfile());
    expect(redacted.name).toBe('Jane Doe');
    expect(redacted.presentOrganisation).toBe('ACME Discom');
    expect(redacted.email).toBeUndefined();
    expect(redacted.yearsOfExperience).toBeUndefined();
    expect(redacted.supportingCredentials).toBeUndefined();
  });

  it('always exposes id/state/underUpdate regardless of consent (not themselves PII)', () => {
    const redacted = redactExpertProfileForViewer(baseProfile({ consentFields: [] }));
    expect(redacted.id).toBe('expert-1');
    expect(redacted.state).toBe('PUBLISHED');
    expect(redacted.underUpdate).toBe(false);
  });

  it('FR-8.3: a withdrawn-consent profile exposes no consentable field at all, even if consentFields still lists them', () => {
    const redacted = redactExpertProfileForViewer(baseProfile({ consentWithdrawnAt: new Date() }));
    expect(redacted.name).toBeUndefined();
    expect(redacted.presentOrganisation).toBeUndefined();
  });

  it('FR-8.6: underUpdate passes through so the UI can show "under update"', () => {
    const redacted = redactExpertProfileForViewer(baseProfile({ underUpdate: true }));
    expect(redacted.underUpdate).toBe(true);
  });

  it('isConsentWithdrawn reflects the withdrawal timestamp', () => {
    expect(isConsentWithdrawn({ consentWithdrawnAt: null })).toBe(false);
    expect(isConsentWithdrawn({ consentWithdrawnAt: new Date() })).toBe(true);
  });
});
