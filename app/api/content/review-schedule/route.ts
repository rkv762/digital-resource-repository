import { NextResponse, NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { isDueForReview } from '@/lib/review-schedule';

export const dynamic = 'force-dynamic';

// FR-10.2: a query-driven "Due for Review" view for Admin/Reviewer/Approver
// — always correct, no scheduler required. Returns every PUBLISHED item
// with a next-review date, flagged `due` where the (countersigned) date has
// passed, so the page can show both "upcoming" and "overdue".
export async function GET(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || !['ADMIN', 'REVIEWER', 'APPROVER'].includes(identity.loginType)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const items = await prisma.contentItem.findMany({
    where: { state: 'PUBLISHED', nextReviewDate: { not: null } },
    orderBy: { nextReviewDate: 'asc' },
  });

  return NextResponse.json({
    items: items.map((item) => ({ ...item, due: isDueForReview(item) })),
  });
}
