import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { approverDecisionSchema } from '@/lib/validation';
import { applyTransition } from '@/lib/content-workflow-service';
import { notifyInPortal, notifyMembersOfPublication } from '@/lib/notify';
import { assertCanConfirmAidaEndorsed } from '@/lib/aida-endorsement';
import { recordAuditEvent } from '@/lib/audit';

// FR-4.4: Approver confirms+publishes (with/without AIDA Endorsed), rejects,
// or returns to Reviewer with suggestions — closing the loop to FR-4.3.
// FR-4.5: publish carries standard attribution forward unchanged.
// FR-4.8: submitter is notified in-portal on every one of these outcomes.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'APPROVER') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = approverDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  }

  const item = await prisma.contentItem.findUnique({ where: { id: params.id } });
  if (!item) return NextResponse.json({ error: 'not-found' }, { status: 404 });
  if (item.designatedApproverId !== identity.userId) {
    return NextResponse.json({ error: 'not-assigned-to-you' }, { status: 403 });
  }

  if (parsed.data.decision === 'REJECT') {
    const updated = await applyTransition({ item, to: 'REJECTED', actorId: identity.userId, actorRole: 'APPROVER', comment: parsed.data.comment });
    await recordAuditEvent({ actorId: identity.userId, action: 'content.approval.reject', targetType: 'ContentItem', targetId: item.id, result: 'SUCCESS' });
    await notifyInPortal({ userId: item.submittedById, eventType: 'CONTENT_REJECTED', payload: { contentItemId: item.id, comment: parsed.data.comment } });
    return NextResponse.json({ item: updated });
  }

  if (parsed.data.decision === 'RETURN') {
    const updated = await applyTransition({ item, to: 'UNDER_REVIEW', actorId: identity.userId, actorRole: 'APPROVER', comment: parsed.data.comment });
    await recordAuditEvent({ actorId: identity.userId, action: 'content.approval.return', targetType: 'ContentItem', targetId: item.id, result: 'SUCCESS' });
    return NextResponse.json({ item: updated });
  }

  // APPROVE: confirm + publish (FR-4.4/4.5). FR-9.1: AIDA Endorsed is a
  // distinct, deliberate flag settable only by Approver — the route itself
  // is already Approver-only, but assertCanConfirmAidaEndorsed is kept as an
  // explicit, testable chokepoint rather than relying solely on the route
  // guard above. FR-9.2: a Reviewer's candidate flag never auto-applies —
  // the Approver may equally publish without it (aidaEndorsed defaults to
  // false regardless of aidaEndorsedCandidate).
  if (parsed.data.aidaEndorsed) {
    assertCanConfirmAidaEndorsed(identity.loginType);
  }
  const updated = await applyTransition({
    item,
    to: 'PUBLISHED',
    actorId: identity.userId,
    actorRole: 'APPROVER',
    comment: parsed.data.comment,
    extraData: {
      aidaEndorsed: parsed.data.aidaEndorsed ?? false,
      publishedAt: new Date(),
      datePosted: item.datePosted ?? new Date(), // FR-3.6/4.5: date posted, set once, on first publish
    },
  });
  await recordAuditEvent({ actorId: identity.userId, action: 'content.approval.publish', targetType: 'ContentItem', targetId: item.id, result: 'SUCCESS', metadata: { aidaEndorsed: parsed.data.aidaEndorsed ?? false } });
  await notifyInPortal({ userId: item.submittedById, eventType: 'CONTENT_APPROVED', payload: { contentItemId: item.id } });
  // FR-6.5: notify every Member (digest by default, immediate for opted-in Members) only on the
  // actual first publish, not on a re-publish after an FR-10.3 route-for-update — a republish
  // already has publishedAt set, so datePosted (not this check) is what stays fixed either way.
  if (!item.publishedAt) {
    await notifyMembersOfPublication(item.id, item.title);
  }
  return NextResponse.json({ item: updated });
}
