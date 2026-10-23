import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { optionalIdentity } from '@/lib/optional-identity';
import { redactForViewer, getPublicView } from '@/lib/visibility';
import { recordAuditEvent } from '@/lib/audit';
import { toJsonSafe } from '@/lib/json-safe';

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

  // FR-13.3: the single public-view chokepoint decides full/teaser/hidden.
  // A logged-in viewer always gets 'full' here (existing FR-3.3 rules
  // govern field-level redaction within that); an anonymous visitor on a
  // Restricted item with publicTeaser NO/UNSET gets 'hidden' — refused
  // entirely, exactly like the pre-FR-13 canAccessRestrictedItem check did —
  // and one with publicTeaser YES gets the strictly limited teaser shape
  // (FR-13.3: title/Category/Subcategory/source organisation/year/summary
  // only, no file/preview/download reference).
  const view = getPublicView(item as any, viewer);
  if (view.mode === 'hidden') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  // FR-6.3/FR-11.1/FR-13.8 view count — a lightweight "this item was opened"
  // counter, distinct from FR-6.4's download count. Incremented best-effort;
  // a lost increment under a race is an acceptable trade-off for not
  // serializing every page view through a transaction. Also logged to
  // AuditEvent (actorId null for anonymous) so FR-13.8's "log anonymous
  // views... separately from Member activity" and FR-11.1's per-item view
  // logging have a queryable, actor-attributed trail, not just the counter.
  await prisma.contentItem.update({ where: { id: item.id }, data: { viewCount: { increment: 1 } } }).catch(() => undefined);
  await recordAuditEvent({
    actorId: identity?.userId ?? null,
    action: 'content.view',
    targetType: 'ContentItem',
    targetId: item.id,
    result: 'SUCCESS',
    metadata: { teaser: view.mode === 'teaser' },
  });

  if (view.mode === 'teaser') {
    // FR-13.3: no related items, no files — a teaser is not a browsing
    // surface, it only exists to point an anonymous visitor at "log in".
    return NextResponse.json(toJsonSafe({ item: view.item, related: [] }));
  }

  // FR-5.5 related-document suggestions: same module+subcategory, ranked by
  // recency (a simple, honest heuristic — "shared tags" isn't a modelled
  // concept on ContentItem in this schema, so recency within the same
  // subcategory is the documented stand-in). Anonymous visitors only ever
  // get related Public items — never a Restricted teaser/hidden row mixed
  // into a "related content" rail.
  const related = await prisma.contentItem.findMany({
    where: {
      id: { not: item.id },
      state: 'PUBLISHED',
      module: item.module,
      subcategoryId: item.subcategoryId ?? undefined,
      accessTier: viewer.loginType ? { in: ['PUBLIC', 'RESTRICTED'] } : 'PUBLIC',
    },
    orderBy: { datePosted: 'desc' },
    take: 5,
  });

  return NextResponse.json(
    toJsonSafe({
      item: redactForViewer(viewer, item as any),
      related: related.map((r) => redactForViewer(viewer, r as any)),
    }),
  );
}
