import { describe, expect, it } from 'vitest';
import { getPublicView, type Viewer } from '../lib/visibility';

// FR-13.2/FR-13.3: the full Public/Restricted x YES/NO/UNSET x
// logged-in/anonymous matrix for lib/visibility.ts#getPublicView — the
// single chokepoint deciding full/teaser/hidden for an item.

function makeItem(accessTier: 'PUBLIC' | 'RESTRICTED', publicTeaser: 'YES' | 'NO' | 'UNSET') {
  return {
    id: 'item-1',
    title: 'A report',
    module: 'BEST_PRACTICES',
    subcategoryId: 'sub-1',
    sourceOrganisationName: 'Acme Discom',
    yearOfOriginalPublication: 2024,
    summary: 'A brief summary.',
    accessTier,
    publicTeaser,
    functionalGroup: 'CYBERSECURITY',
    jurisdictionOrDiscom: 'Maharashtra',
    ownerId: 'owner-1',
    designatedReviewerId: 'rev-1',
    designatedApproverId: 'app-1',
    nextReviewDate: new Date('2027-01-01'),
    nextReviewDateCountersigned: true,
    downloadCount: 7,
    files: ['would-leak-if-included'],
  };
}

const anon: Viewer = { loginType: null };
const member: Viewer = { loginType: 'MEMBER' };
const admin: Viewer = { loginType: 'ADMIN' };

describe('lib/visibility#getPublicView (FR-13.2/FR-13.3)', () => {
  describe('PUBLIC item', () => {
    it.each(['YES', 'NO', 'UNSET'] as const)('is always full regardless of publicTeaser=%s, to anonymous', (teaser) => {
      const result = getPublicView(makeItem('PUBLIC', teaser), anon);
      expect(result.mode).toBe('full');
      expect(result.item?.title).toBe('A report');
      // FR-13.2 exception: Functional Group IS shown to anonymous on a Public item.
      expect((result.item as any).functionalGroup).toBe('CYBERSECURITY');
      // Admin-only fields are still redacted even on a Public item.
      expect((result.item as any).accessTier).toBeUndefined();
      expect((result.item as any).ownerId).toBeUndefined();
    });

    it('is full to a logged-in Member', () => {
      const result = getPublicView(makeItem('PUBLIC', 'UNSET'), member);
      expect(result.mode).toBe('full');
    });

    it('is full to Admin, with admin-only fields visible', () => {
      const result = getPublicView(makeItem('PUBLIC', 'UNSET'), admin);
      expect(result.mode).toBe('full');
      expect((result.item as any).accessTier).toBe('PUBLIC');
    });
  });

  describe('RESTRICTED item, anonymous viewer', () => {
    it('publicTeaser=YES -> teaser, with only the permitted fields', () => {
      const result = getPublicView(makeItem('RESTRICTED', 'YES'), anon);
      expect(result.mode).toBe('teaser');
      const item = result.item as any;
      expect(item.title).toBe('A report');
      expect(item.sourceOrganisationName).toBe('Acme Discom');
      expect(item.yearOfOriginalPublication).toBe(2024);
      expect(item.summary).toBe('A brief summary.');
      expect(item.isTeaser).toBe(true);
      expect(item.teaserLabel).toMatch(/log in/i);
      // No file/preview/download-link/filename/downloadCount/accessTier ever leaks.
      expect(item.files).toBeUndefined();
      expect(item.downloadCount).toBeUndefined();
      expect(item.accessTier).toBeUndefined();
      expect(item.functionalGroup).toBeUndefined();
    });

    it('publicTeaser=NO -> hidden entirely', () => {
      const result = getPublicView(makeItem('RESTRICTED', 'NO'), anon);
      expect(result.mode).toBe('hidden');
      expect(result.item).toBeNull();
    });

    it('publicTeaser=UNSET -> hidden entirely (no default teaser)', () => {
      const result = getPublicView(makeItem('RESTRICTED', 'UNSET'), anon);
      expect(result.mode).toBe('hidden');
      expect(result.item).toBeNull();
    });
  });

  describe('RESTRICTED item, logged-in viewer', () => {
    it.each(['YES', 'NO', 'UNSET'] as const)('is always full to a Member regardless of publicTeaser=%s', (teaser) => {
      const result = getPublicView(makeItem('RESTRICTED', teaser), member);
      expect(result.mode).toBe('full');
      expect((result.item as any).title).toBe('A report');
    });

    it.each(['YES', 'NO', 'UNSET'] as const)('is always full to Admin regardless of publicTeaser=%s', (teaser) => {
      const result = getPublicView(makeItem('RESTRICTED', teaser), admin);
      expect(result.mode).toBe('full');
      expect((result.item as any).accessTier).toBe('RESTRICTED');
    });
  });
});
