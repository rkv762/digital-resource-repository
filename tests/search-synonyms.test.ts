import { describe, expect, it } from 'vitest';
import { expandQueryTerms } from '../lib/search-synonyms';

const ROWS = [
  { term: 'at&c loss', synonyms: ['aggregate technical and commercial loss', 'atc loss'] },
  { term: 'dt', synonyms: ['distribution transformer'] },
];

describe('lib/search-synonyms#expandQueryTerms (FR-5.4)', () => {
  it('expands the canonical/abbreviated form to include its full synonyms', () => {
    const terms = expandQueryTerms('AT&C loss', ROWS);
    expect(terms).toContain('at&c loss');
    expect(terms).toContain('aggregate technical and commercial loss');
    expect(terms).toContain('atc loss');
  });

  it('expands symmetrically from the expanded phrase back to the abbreviation', () => {
    const terms = expandQueryTerms('aggregate technical and commercial loss', ROWS);
    expect(terms).toContain('at&c loss');
  });

  it('is case-insensitive and whitespace-normalizing', () => {
    const terms = expandQueryTerms('  AT&C   LOSS  ', ROWS);
    expect(terms).toContain('aggregate technical and commercial loss');
  });

  it('leaves an unrelated query untouched (no false-positive expansion)', () => {
    const terms = expandQueryTerms('smart meter rollout', ROWS);
    expect(terms).toEqual(['smart meter rollout']);
  });

  it('returns no terms for an empty query', () => {
    expect(expandQueryTerms('', ROWS)).toEqual([]);
  });

  it('matches a different synonym group independently (DT -> distribution transformer)', () => {
    const terms = expandQueryTerms('DT failure analysis', ROWS);
    expect(terms).toContain('dt');
    expect(terms).toContain('distribution transformer');
  });
});
