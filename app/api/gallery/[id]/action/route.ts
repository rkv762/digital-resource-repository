import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { techListingWorkflowActionSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';
import { applyGenericTransition, assignGenericReviewer, assignGenericApprover } from '@/lib/generic-workflow-service';
import { assertFinancialInterestDeclared, FinancialInterestNotDeclaredError } from '@/lib/gallery-financial-interest';

export const dynamic = 'force-dynamic';

// FR-7.3: the same Admin -> Reviewer -> Approver workflow as FR-4, generalised
// via lib/generic-workflow-service.ts. FR-7.7: the financial-interest hard
// gate below blocks the Reviewer/Approver action outright (409) until their
// own declaration row says true — it cannot be bypassed by any request body,
// since it is re-derived from the persisted listing, not the request.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const parsed = techListingWorkflowActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  }
  const { action, comment, edit } = parsed.data;

  const listing = await prisma.technologyListing.findUnique({ where: { id: params.id } });
  if (!listing) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  if (identity.loginType === 'REVIEWER' && listing.designatedReviewerId && listing.designatedReviewerId !== identity.userId) {
    return NextResponse.json({ error: 'not-assigned-to-you' }, { status: 403 });
  }
  if (identity.loginType === 'APPROVER' && listing.designatedApproverId && listing.designatedApproverId !== identity.userId) {
    return NextResponse.json({ error: 'not-assigned-to-you' }, { status: 403 });
  }

  try {
    assertFinancialInterestDeclared(identity.loginType as any, listing);
  } catch (err) {
    if (err instanceof FinancialInterestNotDeclaredError) {
      return NextResponse.json({ error: 'financial-interest-declaration-required', message: err.message }, { status: 409 });
    }
    throw err;
  }

  if (edit) {
    await prisma.technologyListing.update({ where: { id: listing.id }, data: edit as any });
    await recordAuditEvent({ actorId: identity.userId, action: 'gallery.edit', targetType: 'TechnologyListing', targetId: listing.id, result: 'SUCCESS' });
  }

  try {
    if (action === 'forward' && identity.loginType === 'ADMIN' && listing.state !== 'UNDER_REVIEW') {
      const reviewerId = await assignGenericReviewer();
      // DRAFT has no direct ->UNDER_REVIEW edge; chain the two legal hops
      // (see the matching comment in app/api/experts/[id]/action/route.ts).
      let working = listing;
      if (working.state === 'DRAFT') {
        working = await applyGenericTransition({ kind: 'techListing', item: working, to: 'SUBMITTED', actorId: identity.userId, actorRole: 'ADMIN', comment });
      }
      const updated = await applyGenericTransition({
        kind: 'techListing', item: working, to: 'UNDER_REVIEW', actorId: identity.userId, actorRole: 'ADMIN', comment,
        extraData: { designatedReviewerId: reviewerId },
      });
      return NextResponse.json({ listing: updated });
    }
    if (action === 'forward' && (identity.loginType === 'REVIEWER' || identity.loginType === 'ADMIN') && listing.state === 'UNDER_REVIEW') {
      const approverId = await assignGenericApprover();
      const updated = await applyGenericTransition({
        kind: 'techListing', item: listing, to: 'PENDING_APPROVAL', actorId: identity.userId, actorRole: identity.loginType, comment,
        extraData: { designatedApproverId: approverId },
      });
      return NextResponse.json({ listing: updated });
    }
    if (action === 'return') {
      const to = listing.state === 'UNDER_REVIEW' ? 'RETURNED' : listing.state === 'PENDING_APPROVAL' ? 'UNDER_REVIEW' : 'RETURNED';
      const updated = await applyGenericTransition({
        kind: 'techListing', item: listing, to, actorId: identity.userId, actorRole: identity.loginType as any, comment,
      });
      return NextResponse.json({ listing: updated });
    }
    if (action === 'reject' && identity.loginType === 'APPROVER') {
      const updated = await applyGenericTransition({ kind: 'techListing', item: listing, to: 'REJECTED', actorId: identity.userId, actorRole: 'APPROVER', comment });
      return NextResponse.json({ listing: updated });
    }
    if (action === 'publish' && identity.loginType === 'APPROVER') {
      const updated = await applyGenericTransition({
        kind: 'techListing', item: listing, to: 'PUBLISHED', actorId: identity.userId, actorRole: 'APPROVER', comment,
        extraData: { publishedAt: new Date() },
      });
      return NextResponse.json({ listing: updated });
    }
  } catch (err) {
    return NextResponse.json({ error: 'action-failed', message: (err as Error).message }, { status: 409 });
  }

  return NextResponse.json({ error: 'invalid-action-for-role-or-state' }, { status: 409 });
}
