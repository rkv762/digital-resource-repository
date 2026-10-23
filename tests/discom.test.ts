import { describe, expect, it } from 'vitest';
import { emailMatchesDomain, extractEmailDomain } from '../lib/discom';

describe('registration email domain matching (FR-1.3, FR-1.6)', () => {
  it('extracts the domain from an email address', () => {
    expect(extractEmailDomain('ops@south-discom.gov.in')).toBe('south-discom.gov.in');
  });

  it('matches case-insensitively', () => {
    expect(emailMatchesDomain('Ops@South-Discom.GOV.IN', 'south-discom.gov.in')).toBe(true);
  });

  it('rejects a non-matching domain', () => {
    expect(emailMatchesDomain('ops@example.com', 'south-discom.gov.in')).toBe(false);
  });
});
