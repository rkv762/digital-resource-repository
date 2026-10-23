import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { clampToSearchableWindow } from '@/lib/audit-retention';
import { filterAuditEventsForRole } from '@/lib/raci';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 100;

// FR-12.1: date-range search over the (at most) most recent 180 days —
// clampToSearchableWindow refuses to silently search further back than that,
// since the 3-year archive beyond it is "retained", not "online-searchable".
// FR-12.2: the role-based RACI view — lib/raci.ts#filterAuditEventsForRole
// narrows the result set to what this login type is allowed to see, on top
// of (not instead of) the ADMIN/REVIEWER/APPROVER-only route guard
// (lib/rbac.ts) that already keeps a Member or anonymous caller out entirely.
export async function GET(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || !['ADMIN', 'REVIEWER', 'APPROVER'].includes(identity.loginType)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const url = new URL(req.url);
  const fromParam = url.searchParams.get('from');
  const toParam = url.searchParams.get('to');
  const page = Math.max(1, Number(url.searchParams.get('page') ?? '1') || 1);

  const { from, to } = clampToSearchableWindow(
    fromParam ? new Date(fromParam) : null,
    toParam ? new Date(toParam) : null,
  );

  const rows = await prisma.auditEvent.findMany({
    where: { createdAt: { gte: from, lte: to } },
    orderBy: { createdAt: 'desc' },
    take: PAGE_SIZE,
    skip: (page - 1) * PAGE_SIZE,
  });

  const visible = filterAuditEventsForRole(rows, identity.loginType);

  return NextResponse.json({
    events: visible,
    page,
    pageSize: PAGE_SIZE,
    window: { from: from.toISOString(), to: to.toISOString() },
    loginType: identity.loginType,
  });
}
