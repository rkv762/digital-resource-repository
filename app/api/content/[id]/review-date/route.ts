import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { reviewDateProposeSchema } from '@/lib/validation';
import { countersignNextReviewDate, proposeNextReviewDate } from '@/lib/review-schedule';
import { recordAuditEvent } from '@/lib/audit';

// FR-4.7/FR-10.1: Admin sets/modifies the scheduled next-review date (POST);
// it has no effect until the Approver countersigns it (PATCH).
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const parsed = reviewDateProposeSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input' }, { status: 400 });

  const item = await prisma.contentItem.findUnique({ where: { id: params.id } });
  if (!item) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  const patch = proposeNextReviewDate('ADMIN', new Date(parsed.data.nextReviewDate));
  const updated = await prisma.contentItem.update({ where: { id: item.id }, data: patch });
  await recordAuditEvent({ actorId: identity.userId, action: 'content.reviewDate.proposed', targetType: 'ContentItem', targetId: item.id, result: 'SUCCESS' });
  return NextResponse.json({ item: updated });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'APPROVER') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const item = await prisma.contentItem.findUnique({ where: { id: params.id } });
  if (!item) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  try {
    const patch = countersignNextReviewDate('APPROVER', item);
    const updated = await prisma.contentItem.update({ where: { id: item.id }, data: patch });
    await recordAuditEvent({ actorId: identity.userId, action: 'content.reviewDate.countersigned', targetType: 'ContentItem', targetId: item.id, result: 'SUCCESS' });
    return NextResponse.json({ item: updated });
  } catch (err) {
    return NextResponse.json({ error: 'countersign-failed', message: (err as Error).message }, { status: 409 });
  }
}
