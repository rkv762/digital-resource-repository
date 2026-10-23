import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { optionalIdentity } from '@/lib/optional-identity';
import { canAccessRestrictedItem, redactForViewer } from '@/lib/visibility';

export const dynamic = 'force-dynamic';

// FR-6.3/FR-6.4/FR-6.6: item detail — metadata, viewer-scoped visibility
// (FR-3.3 via lib/visibility.ts), files for the in-browser viewer dispatch,
// and the download count. Only a PUBLISHED item is ever servable here; a
// Restricted item is refused entirely (not just redacted) to an anonymous
// viewer, per FR-6.6/FR-13.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = await optionalIdentity(req);
  const viewer = { loginType: identity?.loginType ?? null };

  const item = await prisma.contentItem.findUnique({
    where: { id: params.id },
    include: { files: true, subcategory: true },
  });
  if (!item || item.state !== 'PUBLISHED') {
    return NextResponse.json({ error: 'not-found' }, { status: 404 });
  }
  if (!canAccessRestrictedItem(viewer, item.accessTier)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  // FR-6.3 view count — a lightweight "this item was opened" counter,
  // distinct from FR-6.4's download count. Incremented best-effort; a lost
  // increment under a race is an acceptable trade-off for not serializing
  // every page view through a transaction.
  await prisma.contentItem.update({ where: { id: item.id }, data: { viewCount: { increment: 1 } } }).catch(() => undefined);

  // FR-5.5 related-document suggestions: same module+subcategory, ranked by
  // recency (a simple, honest heuristic — "shared tags" isn't a modelled
  // concept on ContentItem in this schema, so recency within the same
  // subcategory is the documented stand-in).
  const related = await prisma.contentItem.findMany({
    where: {
      id: { not: item.id },
      state: 'PUBLISHED',
      module: item.module,
      subcategoryId: item.subcategoryId ?? undefined,
      accessTier: { in: viewer.loginType ? ['PUBLIC', 'RESTRICTED'] : ['PUBLIC'] },
    },
    orderBy: { datePosted: 'desc' },
    take: 5,
  });

  return NextResponse.json({
    item: redactForViewer(viewer, item as any),
    related: related.map((r) => redactForViewer(viewer, r as any)),
  });
}
