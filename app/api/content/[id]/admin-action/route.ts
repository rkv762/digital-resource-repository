import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { adminForwardSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';
import { enforceAttributionOnEdit } from '@/lib/attribution';
import { applyTransition, assignReviewer } from '@/lib/content-workflow-service';
import { notifyInPortal } from '@/lib/notify';

// FR-4.2: Admin has full view/edit of every submission before forwarding it
// to a Reviewer (with FR-2.9 recusal routing applied), or can return it to
// the submitter directly.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const url = new URL(req.url);
  const action = url.searchParams.get('action'); // 'forward' | 'return'
  const body = await req.json().catch(() => ({}));
  const parsed = adminForwardSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  }

  const item = await prisma.contentItem.findUnique({ where: { id: params.id } });
  if (!item) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  // FR-2.4: Admin may edit, but never reattribute the source organisation.
  if (parsed.data.edit) {
    const guardedEdit = enforceAttributionOnEdit('ADMIN', item.sourceOrganisationName, parsed.data.edit as any);
    await prisma.contentItem.update({ where: { id: item.id }, data: guardedEdit });
    await recordAuditEvent({ actorId: identity.userId, action: 'content.admin.minorEdit', targetType: 'ContentItem', targetId: item.id, result: 'SUCCESS' });
  }

  if (action === 'return') {
    const updated = await applyTransition({
      item,
      to: 'RETURNED',
      actorId: identity.userId,
      actorRole: 'ADMIN',
      comment: parsed.data.comment,
    });
    await recordAuditEvent({ actorId: identity.userId, action: 'content.admin.return', targetType: 'ContentItem', targetId: item.id, result: 'SUCCESS' });
    await notifyInPortal({ userId: item.submittedById, eventType: 'CONTENT_RETURNED', payload: { contentItemId: item.id, comment: parsed.data.comment } });
    return NextResponse.json({ item: updated });
  }

  // default: forward to Reviewer
  try {
    const reviewerId = await assignReviewer(item);
    const updated = await applyTransition({
      item,
      to: 'UNDER_REVIEW',
      actorId: identity.userId,
      actorRole: 'ADMIN',
      comment: parsed.data.comment,
      extraData: { designatedReviewerId: reviewerId },
    });
    await recordAuditEvent({ actorId: identity.userId, action: 'content.admin.forward', targetType: 'ContentItem', targetId: item.id, result: 'SUCCESS' });
    return NextResponse.json({ item: updated });
  } catch (err) {
    return NextResponse.json({ error: 'forward-failed', message: (err as Error).message }, { status: 409 });
  }
}
