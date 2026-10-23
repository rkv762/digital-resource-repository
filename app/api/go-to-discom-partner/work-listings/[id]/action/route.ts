import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { discomWorkListingWorkflowActionSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';
import { applyGenericTransition, assignGenericReviewer, assignGenericApprover } from '@/lib/generic-workflow-service';

export const dynamic = 'force-dynamic';

// FR-8.10: same Admin -> Reviewer -> Approver workflow as FR-4, generalised
// the same way as app/api/gallery/[id]/action/route.ts and
// app/api/experts/[id]/action/route.ts — see lib/generic-workflow-service.ts.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const parsed = discomWorkListingWorkflowActionSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  const { action, comment, edit } = parsed.data;

  const listing = await prisma.discomWorkListing.findUnique({ where: { id: params.id } });
  if (!listing) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  if (identity.loginType === 'REVIEWER' && listing.designatedReviewerId && listing.designatedReviewerId !== identity.userId) {
    return NextResponse.json({ error: 'not-assigned-to-you' }, { status: 403 });
  }
  if (identity.loginType === 'APPROVER' && listing.designatedApproverId && listing.designatedApproverId !== identity.userId) {
    return NextResponse.json({ error: 'not-assigned-to-you' }, { status: 403 });
  }

  if (edit) {
    await prisma.discomWorkListing.update({ where: { id: listing.id }, data: edit as any });
    await recordAuditEvent({ actorId: identity.userId, action: 'goToDiscomPartner.workListing.edit', targetType: 'DiscomWorkListing', targetId: listing.id, result: 'SUCCESS' });
  }

  const current = await prisma.discomWorkListing.findUnique({ where: { id: listing.id } });
  if (!current) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  try {
    if (action === 'forward' && identity.loginType === 'ADMIN' && current.state !== 'UNDER_REVIEW') {
      const reviewerId = await assignGenericReviewer();
      let working = current;
      if (working.state === 'DRAFT') {
        working = await applyGenericTransition({ kind: 'discomWorkListing', item: working, to: 'SUBMITTED', actorId: identity.userId, actorRole: 'ADMIN', comment });
      }
      const updated = await applyGenericTransition({
        kind: 'discomWorkListing', item: working, to: 'UNDER_REVIEW', actorId: identity.userId, actorRole: 'ADMIN', comment,
        extraData: { designatedReviewerId: reviewerId },
      });
      return NextResponse.json({ listing: updated });
    }
    if (action === 'forward' && (identity.loginType === 'REVIEWER' || identity.loginType === 'ADMIN') && current.state === 'UNDER_REVIEW') {
      const approverId = await assignGenericApprover();
      const updated = await applyGenericTransition({
        kind: 'discomWorkListing', item: current, to: 'PENDING_APPROVAL', actorId: identity.userId, actorRole: identity.loginType, comment,
        extraData: { designatedApproverId: approverId },
      });
      return NextResponse.json({ listing: updated });
    }
    if (action === 'return') {
      const to = current.state === 'UNDER_REVIEW' ? 'RETURNED' : 'UNDER_REVIEW';
      const updated = await applyGenericTransition({ kind: 'discomWorkListing', item: current, to, actorId: identity.userId, actorRole: identity.loginType as any, comment });
      return NextResponse.json({ listing: updated });
    }
    if (action === 'reject' && identity.loginType === 'APPROVER') {
      const updated = await applyGenericTransition({ kind: 'discomWorkListing', item: current, to: 'REJECTED', actorId: identity.userId, actorRole: 'APPROVER', comment });
      return NextResponse.json({ listing: updated });
    }
    if (action === 'publish' && identity.loginType === 'APPROVER') {
      const updated = await applyGenericTransition({ kind: 'discomWorkListing', item: current, to: 'PUBLISHED', actorId: identity.userId, actorRole: 'APPROVER', comment });
      return NextResponse.json({ listing: updated });
    }
  } catch (err) {
    return NextResponse.json({ error: 'action-failed', message: (err as Error).message }, { status: 409 });
  }

  return NextResponse.json({ error: 'invalid-action-for-role-or-state' }, { status: 409 });
}
