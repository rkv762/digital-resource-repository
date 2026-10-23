import { prisma } from './prisma';
import { redactForViewer, visibleAccessTiersFor, type Viewer } from './visibility';

// FR-6.1: a distinct "Newly Added" area, separate from category listings,
// showing up to 2 items published repository-wide in the last 7 days,
// newest first. Reusable so the (later-phase) home page and this phase's
// temporary exercise route (app/newly-added/page.tsx) both call the same
// query rather than re-deriving the "last 7 days, top 2" rule twice.
export async function getNewlyAddedItems(viewer: Viewer) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const items = await prisma.contentItem.findMany({
    where: {
      state: 'PUBLISHED',
      datePosted: { gte: sevenDaysAgo },
      accessTier: { in: visibleAccessTiersFor(viewer) },
    },
    orderBy: { datePosted: 'desc' },
    take: 2,
  });

  return items.map((item) => redactForViewer(viewer, item as any));
}
