import { describe, expect, it } from 'vitest';
import { canDownloadOrStream } from '../lib/download-auth';

describe('lib/download-auth#canDownloadOrStream (FR-6.4/FR-6.6)', () => {
  const cleanFile = { scanStatus: 'CLEAN' };

  it('refuses a non-published item to anyone, even Admin', () => {
    expect(canDownloadOrStream({ loginType: 'ADMIN' }, { state: 'DRAFT', accessTier: 'PUBLIC' }, cleanFile)).toEqual({
      allowed: false,
      reason: 'NOT_PUBLISHED',
    });
  });

  it('allows anonymous download of a Public published item', () => {
    expect(canDownloadOrStream({ loginType: null }, { state: 'PUBLISHED', accessTier: 'PUBLIC' }, cleanFile)).toEqual({
      allowed: true,
    });
  });

  it('refuses anonymous download of a Restricted item', () => {
    expect(canDownloadOrStream({ loginType: null }, { state: 'PUBLISHED', accessTier: 'RESTRICTED' }, cleanFile)).toEqual({
      allowed: false,
      reason: 'ACCESS_DENIED',
    });
  });

  it('allows a logged-in Member to download a Restricted item', () => {
    expect(canDownloadOrStream({ loginType: 'MEMBER' }, { state: 'PUBLISHED', accessTier: 'RESTRICTED' }, cleanFile)).toEqual({
      allowed: true,
    });
  });

  it('allows a privileged login to download a Restricted item', () => {
    expect(canDownloadOrStream({ loginType: 'REVIEWER' }, { state: 'PUBLISHED', accessTier: 'RESTRICTED' }, cleanFile)).toEqual({
      allowed: true,
    });
  });

  it('refuses a file that has not cleared the malware scan, even if published and public', () => {
    expect(
      canDownloadOrStream({ loginType: null }, { state: 'PUBLISHED', accessTier: 'PUBLIC' }, { scanStatus: 'PENDING' }),
    ).toEqual({ allowed: false, reason: 'FILE_NOT_CLEAN' });

    expect(
      canDownloadOrStream({ loginType: 'MEMBER' }, { state: 'PUBLISHED', accessTier: 'PUBLIC' }, { scanStatus: 'QUARANTINED' }),
    ).toEqual({ allowed: false, reason: 'FILE_NOT_CLEAN' });
  });

  it('checks NOT_PUBLISHED before ACCESS_DENIED (publication state is the first gate)', () => {
    expect(canDownloadOrStream({ loginType: null }, { state: 'UNDER_REVIEW', accessTier: 'RESTRICTED' }, cleanFile)).toEqual({
      allowed: false,
      reason: 'NOT_PUBLISHED',
    });
  });
});
