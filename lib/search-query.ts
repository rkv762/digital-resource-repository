// FR-5.2/5.3/5.5/5.7/6.2: pure query-building helpers for the search and
// module-listing routes, kept free of Prisma/DB calls so they're unit
// testable without a live Postgres (the routes themselves do the $queryRaw
// work using what these functions produce).

/**
 * Builds a Postgres to_tsquery expression from the already-synonym-expanded
 * terms (see lib/search-synonyms.ts#expandQueryTerms). Each term/phrase is
 * ANDed internally (every word in the phrase must appear) and the terms are
 * ORed against each other (any recognised phrasing matches) — this is what
 * lets "AT&C loss" and "aggregate technical and commercial loss" both hit
 * the same indexed content.
 */
export function buildTsQueryExpression(terms: string[]): string | null {
  const clauses = terms
    .map((term) =>
      term
        .replace(/[&|!():*<>]/g, ' ') // strip tsquery operator characters from user input
        .split(/\s+/)
        .filter((word) => word.length > 0)
        .join(' & '),
    )
    .filter((clause) => clause.length > 0);

  if (clauses.length === 0) return null;
  return clauses.map((c) => `(${c})`).join(' | ');
}

export type ContentSortKey = 'DATE' | 'MOST_VIEWED' | 'MOST_RELEVANT';

export interface SortOrderClause {
  // Prisma orderBy-shaped array for the two sorts that don't need ts_rank.
  // MOST_RELEVANT is only meaningful with a search query present — the
  // route handles that case itself via raw SQL ORDER BY ts_rank(...), and
  // this function reports that fallback rather than silently picking one.
  orderBy: Array<Record<string, 'asc' | 'desc'>> | null;
  usesRelevanceRanking: boolean;
}

/**
 * FR-6.2: default ordering within every category listing is date posted,
 * most recent first; the caller may switch to Most Viewed or Most Relevant.
 * Most Relevant only makes sense when a keyword query is present (there is
 * nothing to rank against otherwise) — callers must fall back to DATE in
 * that case, which this function signals via usesRelevanceRanking=false.
 */
export function buildContentSortOrder(sort: ContentSortKey | undefined, hasQuery: boolean): SortOrderClause {
  const effectiveSort: ContentSortKey = sort === 'MOST_RELEVANT' && !hasQuery ? 'DATE' : sort ?? 'DATE';

  if (effectiveSort === 'MOST_RELEVANT') {
    return { orderBy: null, usesRelevanceRanking: true };
  }
  if (effectiveSort === 'MOST_VIEWED') {
    return { orderBy: [{ viewCount: 'desc' }, { datePosted: 'desc' }], usesRelevanceRanking: false };
  }
  return { orderBy: [{ datePosted: 'desc' }], usesRelevanceRanking: false };
}
