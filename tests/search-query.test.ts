import { describe, expect, it } from 'vitest';
import { buildTsQueryExpression, buildContentSortOrder } from '../lib/search-query';

describe('lib/search-query#buildTsQueryExpression (FR-5.3/FR-5.5)', () => {
  it('ANDs words within a phrase and ORs separate phrases', () => {
    expect(buildTsQueryExpression(['at&c loss', 'aggregate technical and commercial loss'])).toBe(
      '(at & c & loss) | (aggregate & technical & and & commercial & loss)',
    );
  });

  it('strips tsquery operator characters from user input', () => {
    expect(buildTsQueryExpression(['foo & bar | baz'])).toBe('(foo & bar & baz)');
  });

  it('returns null for no terms', () => {
    expect(buildTsQueryExpression([])).toBeNull();
    expect(buildTsQueryExpression([''])).toBeNull();
  });
});

describe('lib/search-query#buildContentSortOrder (FR-6.2)', () => {
  it('defaults to date-posted descending', () => {
    expect(buildContentSortOrder(undefined, false)).toEqual({
      orderBy: [{ datePosted: 'desc' }],
      usesRelevanceRanking: false,
    });
  });

  it('supports Most Viewed', () => {
    const result = buildContentSortOrder('MOST_VIEWED', false);
    expect(result.usesRelevanceRanking).toBe(false);
    expect(result.orderBy?.[0]).toEqual({ viewCount: 'desc' });
  });

  it('supports Most Relevant when a query is present', () => {
    expect(buildContentSortOrder('MOST_RELEVANT', true)).toEqual({ orderBy: null, usesRelevanceRanking: true });
  });

  it('falls back to DATE for Most Relevant with no query (nothing to rank against)', () => {
    expect(buildContentSortOrder('MOST_RELEVANT', false)).toEqual({
      orderBy: [{ datePosted: 'desc' }],
      usesRelevanceRanking: false,
    });
  });
});
