import { NextRequest, NextResponse } from 'next/server';
import type { LoginType, WorkflowState } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { redactForViewer } from '@/lib/visibility';
import { toJsonSafe } from '@/lib/json-safe';

export const dynamic = 'force-dynamic';

// FR-4.2/4.3/4.4: each role's queue is just "items currently in the state
// that role acts on", filterable by module/category. Reviewer only sees
// items assigned to them (or, for an Admin viewing the Reviewer queue,
// everything — Admin has the same edit rights as Reviewer per FR-2.4).
const QUEUE_STATE_BY_ROLE: Partial<Record<LoginType, WorkflowState>> = {
  ADMIN: 'SUBMITTED',
  REVIEWER: 'UNDER_REVIEW',
  APPROVER: 'PENDING_APPROVAL',
};

export async function GET(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const state = QUEUE_STATE_BY_ROLE[identity.loginType];
  if (!state) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const module = req.nextUrl.searchParams.get('module') ?? undefined;

  const items = await prisma.contentItem.findMany({
    where: {
      state,
      module: module ? (module as any) : undefined,
      ...(identity.loginType === 'REVIEWER' ? { designatedReviewerId: identity.userId } : {}),
    },
    include: { subcategory: true, files: true },
    orderBy: { updatedAt: 'asc' },
  });

  return NextResponse.json(
    toJsonSafe({
      items: items.map((item) => redactForViewer({ loginType: identity.loginType }, item as any)),
    }),
  );
}
