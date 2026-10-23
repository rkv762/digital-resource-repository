import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { reviewerDecisionSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';
import { enforceAttributionOnEdit } from '@/lib/attribution';
import { applyTransition, assignApprover } from '@/lib/content-workflow-service';
import { notifyInPortal } from '@/lib/notify';
import { assertCanFlagAidaEndorsedCandidate } from '@/lib/aida-endorsement';
import { assertPublicTeaserSetBeforeForward, PublicTeaserRequiredError } from '@/lib/public-teaser-gate';

// FR-4.3: Reviewer (same edit rights as Admin, FR-2.4) assesses the item —
// the FR-3.9 rights declaration is on the record they're viewing — and
// either forwards to Approver or returns to Admin/submitter with written
// suggestions (the `comment` field).
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || (identity.loginType !== 'REVIEWER' && identity.loginType !== 'ADMIN')) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = reviewerDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  }

  const item = await prisma.contentItem.findUnique({ where: { id: params.id } });
  if (!item) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  if (identity.loginType === 'REVIEWER' && item.designatedReviewerId !== identity.userId) {
    return NextResponse.json({ error: 'not-assigned-to-you' }, { status: 403 });
  }
  if (!item.rightsDeclaration) {
    return NextResponse.json({ error: 'rights-declaration-missing' }, { status: 409 }); // FR-3.9: must be visible/confirmed before forwarding
  }

  if (parsed.data.edit) {
    const guardedEdit = enforceAttributionOnEdit(identity.loginType, item.sourceOrganisationName, parsed.data.edit as any);
    await prisma.contentItem.update({ where: { id: item.id }, data: guardedEdit });
    await recordAuditEvent({ actorId: identity.userId, action: 'content.reviewer.minorEdit', targetType: 'ContentItem', targetId: item.id, result: 'SUCCESS' });
  }

  if (parsed.data.decision === 'RETURN') {
    const updated = await applyTransition({
      item,
      to: 'RETURNED',
      actorId: identity.userId,
      actorRole: identity.loginType,
      comment: parsed.data.comment,
    });
    await recordAuditEvent({ actorId: identity.userId, action: 'content.review.return', targetType: 'ContentItem', targetId: item.id, result: 'SUCCESS' });
    await notifyInPortal({ userId: item.submittedById, eventType: 'CONTENT_RETURNED', payload: { contentItemId: item.id, comment: parsed.data.comment } });
    return NextResponse.json({ item: updated });
  }

  // FR-9.2: Reviewer-flagged candidate — advisory only, the Approver decides.
  if (parsed.data.aidaEndorsedCandidate !== undefined) {
    assertCanFlagAidaEndorsedCandidate(identity.loginType);
  }

  // FR-13.4: a Restricted item must have publicTeaser set (YES/NO) before it
  // can be forwarded — apply the Reviewer's choice first (if sent), then
  // enforce the gate as a hard check against the item as it now stands, not
  // merely trusting that the UI asked for it.
  let effectivePublicTeaser = item.publicTeaser;
  if (parsed.data.publicTeaser) {
    await prisma.contentItem.update({ where: { id: item.id }, data: { publicTeaser: parsed.data.publicTeaser } });
    effectivePublicTeaser = parsed.data.publicTeaser;
  }
  try {
    assertPublicTeaserSetBeforeForward({ accessTier: item.accessTier, publicTeaser: effectivePublicTeaser });
  } catch (err) {
    if (err instanceof PublicTeaserRequiredError) {
      return NextResponse.json({ error: 'public-teaser-required', message: err.message }, { status: 409 });
    }
    throw err;
  }

  try {
    const approverId = await assignApprover();
    const updated = await applyTransition({
      item,
      to: 'PENDING_APPROVAL',
      actorId: identity.userId,
      actorRole: identity.loginType,
      comment: parsed.data.comment,
      extraData: {
        designatedApproverId: approverId,
        ...(parsed.data.aidaEndorsedCandidate !== undefined
          ? { aidaEndorsedCandidate: parsed.data.aidaEndorsedCandidate }
          : {}),
      },
    });
    await recordAuditEvent({ actorId: identity.userId, action: 'content.review.forward', targetType: 'ContentItem', targetId: item.id, result: 'SUCCESS' });
    return NextResponse.json({ item: updated });
  } catch (err) {
    return NextResponse.json({ error: 'forward-failed', message: (err as Error).message }, { status: 409 });
  }
}
