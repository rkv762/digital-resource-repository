import { prisma } from './prisma';
import { redactForViewer, visibleAccessTiersFor, getPublicView, type Viewer } from './visibility';

// FR-6.1: a distinct "Newly Added" area, separate from category listings,
// showing up to 2 items published repository-wide in the last 7 days,
// newest first. Reusable so the home page (FR-13.1) and the temporary
// exercise route (app/newly-added/page.tsx) both call the same query rather
// than re-deriving the "last 7 days, top 2" rule twice.
//
// FR-13.1/FR-13.3: for an anonymous viewer this must be "Public items +
// permitted teasers only" — a RESTRICTED item with publicTeaser=YES is
// included as a teaser (never NO/UNSET, which stays fully invisible here as
// everywhere else). A logged-in viewer's query is unchanged from before.
export async function getNewlyAddedItems(viewer: Viewer) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const isAnonymous = viewer.loginType === null;

  const items = await prisma.contentItem.findMany({
    where: {
      state: 'PUBLISHED',
      datePosted: { gte: sevenDaysAgo },
      ...(isAnonymous
        ? { OR: [{ accessTier: 'PUBLIC' }, { accessTier: 'RESTRICTED', publicTeaser: 'YES' }] }
        : { accessTier: { in: visibleAccessTiersFor(viewer) } }),
    },
    orderBy: { datePosted: 'desc' },
    take: 2,
  });

  if (!isAnonymous) {
    return items.map((item) => redactForViewer(viewer, item as any));
  }
  return items.map((item) => getPublicView(item as any, viewer).item);
}
