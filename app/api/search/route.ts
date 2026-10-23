import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { optionalIdentity } from '@/lib/optional-identity';
import { visibleAccessTiersFor, redactForViewer } from '@/lib/visibility';
import { expandQueryTerms, listSynonyms } from '@/lib/search-synonyms';
import { buildTsQueryExpression, buildContentSortOrder, type ContentSortKey } from '@/lib/search-query';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 20;
const MODULE_KEYS = [
  'RESEARCH_STUDY_REPORTS',
  'BEST_PRACTICES',
  'CASE_STUDIES',
  'TRAINING_MATERIAL',
  'EXPERTS',
  'GO_TO_DISCOM_PARTNER',
  'TECH_GALLERY',
];

interface RawRow {
  id: string;
  module: string;
  subcategoryId: string | null;
  title: string;
  summary: string | null;
  sourceOrganisationName: string;
  yearOfOriginalPublication: number;
  datePosted: Date | null;
  aidaEndorsed: boolean;
  downloadCount: number;
  viewCount: number;
  accessTier: string;
  functionalGroup: string | null;
  rank: number | null;
}

/**
 * FR-5.2 (central search, across every module) + FR-5.7 (per-module search,
 * via ?module=) are the same route: FR-5.7 is simply this query with the
 * module facet pinned, so there is one code path to keep correct rather than
 * two that could drift (the task brief explicitly allows either shape).
 * FR-5.1: facets are Category/Subcategory/date only — Functional Group,
 * Access Tier and jurisdiction are never accepted as filters here, and the
 * visible accessTier *set* (not a filter the caller controls) comes solely
 * from lib/visibility.ts#visibleAccessTiersFor, the same chokepoint every
 * other viewer-facing surface uses.
 */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const q = (url.searchParams.get('q') ?? '').trim();
  const moduleParam = url.searchParams.get('module');
  const moduleKey = moduleParam && MODULE_KEYS.includes(moduleParam) ? moduleParam : null;
  const subcategoryId = url.searchParams.get('subcategoryId');
  const dateFrom = url.searchParams.get('dateFrom');
  const dateTo = url.searchParams.get('dateTo');
  const sortParam = url.searchParams.get('sort') as ContentSortKey | null;
  const page = Math.max(1, Number(url.searchParams.get('page') ?? '1') || 1);

  const identity = await optionalIdentity(req);
  const viewer = { loginType: identity?.loginType ?? null };
  const tiers = visibleAccessTiersFor(viewer);

  const synonymRows = await listSynonyms();
  const expandedTerms = q ? expandQueryTerms(q, synonymRows) : [];
  const tsQuery = q ? buildTsQueryExpression(expandedTerms) : null;

  const { orderBy, usesRelevanceRanking } = buildContentSortOrder(sortParam ?? undefined, !!tsQuery);

  const conditions: Prisma.Sql[] = [
    Prisma.sql`"state" = 'PUBLISHED'`,
    Prisma.sql`"accessTier" IN (${Prisma.join(tiers)})`,
  ];
  if (moduleKey) conditions.push(Prisma.sql`"module" = ${moduleKey}`);
  if (subcategoryId) conditions.push(Prisma.sql`"subcategoryId" = ${subcategoryId}`);
  if (dateFrom) conditions.push(Prisma.sql`"datePosted" >= ${new Date(dateFrom)}`);
  if (dateTo) conditions.push(Prisma.sql`"datePosted" <= ${new Date(dateTo)}`);
  if (tsQuery) conditions.push(Prisma.sql`"searchVector" @@ to_tsquery('english', ${tsQuery})`);

  const whereSql = Prisma.join(conditions, ' AND ');
  const rankSelect = tsQuery
    ? Prisma.sql`, ts_rank("searchVector", to_tsquery('english', ${tsQuery})) AS rank`
    : Prisma.sql`, NULL::float AS rank`;
  const orderSql =
    usesRelevanceRanking && tsQuery
      ? Prisma.sql`ORDER BY rank DESC NULLS LAST`
      : Prisma.join(
          (orderBy ?? [{ datePosted: 'desc' as const }]).map((clause) => {
            const entries = Object.entries(clause);
            const [field, direction] = entries[0] ?? ['datePosted', 'desc'];
            return Prisma.sql`"${Prisma.raw(field)}" ${Prisma.raw(direction)} NULLS LAST`;
          }),
          ', ',
        );

  let rows: RawRow[] = [];
  let totalCount = 0;

  try {
    rows = await prisma.$queryRaw<RawRow[]>(Prisma.sql`
      SELECT id, module, "subcategoryId", title, summary, "sourceOrganisationName",
             "yearOfOriginalPublication", "datePosted", "aidaEndorsed", "downloadCount",
             "viewCount", "accessTier", "functionalGroup" ${rankSelect}
      FROM "ContentItem"
      WHERE ${whereSql}
      ORDER BY ${orderSql}
      LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}
    `);

    const countRows = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
      SELECT COUNT(*)::bigint AS count FROM "ContentItem" WHERE ${whereSql}
    `);
    totalCount = Number(countRows[0]?.count ?? 0);
  } catch (err) {
    // No live Postgres (or the FR-5.3 tsvector/GIN migration hasn't been
    // applied yet) in this sandbox — real query, not exercised end-to-end.
    // See docs/implementation-status.md.
    console.error('[search] query failed', err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: 'search-unavailable', message: 'Full-text search needs a live Postgres with the FR-5.3 migration applied.' },
      { status: 503 },
    );
  }

  // FR-5.5: log unmet (zero-result) keyword queries for search analytics.
  if (q && totalCount === 0) {
    await prisma.searchQueryLog.create({
      data: {
        query: q,
        resultCount: 0,
        isAnonymous: !identity,
        userId: identity?.userId,
        module: moduleKey as any,
      },
    });
  } else if (q) {
    await prisma.searchQueryLog.create({
      data: { query: q, resultCount: totalCount, isAnonymous: !identity, userId: identity?.userId, module: moduleKey as any },
    });
  }

  const items = rows.map((row) => redactForViewer(viewer, row as any));

  // FR-5.1 facets: Category and Subcategory counts over the same
  // state/accessTier-filtered (but not module/subcategory-filtered) set, so
  // the facet list reflects what else is browsable from here.
  const facetConditions = conditions.filter((_, i) => i < 2); // state + accessTier only
  const facetWhereSql = Prisma.join(facetConditions, ' AND ');
  const moduleFacets = await prisma.$queryRaw<Array<{ module: string; count: bigint }>>(Prisma.sql`
    SELECT module, COUNT(*)::bigint AS count FROM "ContentItem" WHERE ${facetWhereSql} GROUP BY module
  `).catch(() => []);

  return NextResponse.json({
    items,
    page,
    pageSize: PAGE_SIZE,
    totalCount,
    facets: {
      modules: moduleFacets.map((f) => ({ module: f.module, count: Number(f.count) })),
    },
    expandedTerms, // surfaced so the UI can show "also matched: ..." (FR-5.4 transparency)
  });
}
