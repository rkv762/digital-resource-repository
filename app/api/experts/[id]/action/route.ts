import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { expertWorkflowActionSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';
import { applyGenericTransition, assignGenericReviewer, assignGenericApprover } from '@/lib/generic-workflow-service';

export const dynamic = 'force-dynamic';

// FR-8.4: the same Admin -> Reviewer -> Approver workflow as FR-4.
// FR-8.6: an edit that changes the org (or anything else, via `edit`) while
// the profile is already PUBLISHED sets `underUpdate: true` so the public
// side can show "under update" until the Approver re-publishes it; cleared
// automatically by the publish action below.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const parsed = expertWorkflowActionSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  const { action, comment, edit } = parsed.data;

  const profile = await prisma.expertProfile.findUnique({ where: { id: params.id } });
  if (!profile) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  if (identity.loginType === 'REVIEWER' && profile.designatedReviewerId && profile.designatedReviewerId !== identity.userId) {
    return NextResponse.json({ error: 'not-assigned-to-you' }, { status: 403 });
  }
  if (identity.loginType === 'APPROVER' && profile.designatedApproverId && profile.designatedApproverId !== identity.userId) {
    return NextResponse.json({ error: 'not-assigned-to-you' }, { status: 403 });
  }

  if (edit) {
    const underUpdate = profile.state === 'PUBLISHED'; // FR-8.6: editing an already-published profile flags it
    await prisma.expertProfile.update({ where: { id: profile.id }, data: { ...edit, underUpdate } as any });
    await recordAuditEvent({ actorId: identity.userId, action: 'experts.edit', targetType: 'ExpertProfile', targetId: profile.id, result: 'SUCCESS' });
  }

  const current = await prisma.expertProfile.findUnique({ where: { id: profile.id } });
  if (!current) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  try {
    if (action === 'forward' && identity.loginType === 'ADMIN' && current.state !== 'UNDER_REVIEW') {
      const reviewerId = await assignGenericReviewer();
      // DRAFT has no direct ->UNDER_REVIEW edge (the graph mirrors FR-4's
      // Member-submits-first shape); Admin is both "submitter" and
      // "forwarder" for these Admin-entered-on-someone's-behalf modules, so
      // chain the two legal hops in one action rather than exposing a
      // pointless separate "submit" step nobody else would ever call.
      let working = current;
      if (working.state === 'DRAFT') {
        working = await applyGenericTransition({ kind: 'expertProfile', item: working, to: 'SUBMITTED', actorId: identity.userId, actorRole: 'ADMIN', comment });
      }
      const updated = await applyGenericTransition({
        kind: 'expertProfile', item: working, to: 'UNDER_REVIEW', actorId: identity.userId, actorRole: 'ADMIN', comment,
        extraData: { designatedReviewerId: reviewerId },
      });
      return NextResponse.json({ expert: updated });
    }
    if (action === 'forward' && (identity.loginType === 'REVIEWER' || identity.loginType === 'ADMIN') && current.state === 'UNDER_REVIEW') {
      const approverId = await assignGenericApprover();
      const updated = await applyGenericTransition({
        kind: 'expertProfile', item: current, to: 'PENDING_APPROVAL', actorId: identity.userId, actorRole: identity.loginType, comment,
        extraData: { designatedApproverId: approverId },
      });
      return NextResponse.json({ expert: updated });
    }
    if (action === 'return') {
      const to = current.state === 'UNDER_REVIEW' ? 'RETURNED' : 'UNDER_REVIEW';
      const updated = await applyGenericTransition({ kind: 'expertProfile', item: current, to, actorId: identity.userId, actorRole: identity.loginType as any, comment });
      return NextResponse.json({ expert: updated });
    }
    if (action === 'reject' && identity.loginType === 'APPROVER') {
      const updated = await applyGenericTransition({ kind: 'expertProfile', item: current, to: 'REJECTED', actorId: identity.userId, actorRole: 'APPROVER', comment });
      return NextResponse.json({ expert: updated });
    }
    if (action === 'publish' && identity.loginType === 'APPROVER') {
      const updated = await applyGenericTransition({
        kind: 'expertProfile', item: current, to: 'PUBLISHED', actorId: identity.userId, actorRole: 'APPROVER', comment,
        extraData: { underUpdate: false },
      });
      return NextResponse.json({ expert: updated });
    }
  } catch (err) {
    return NextResponse.json({ error: 'action-failed', message: (err as Error).message }, { status: 409 });
  }

  return NextResponse.json({ error: 'invalid-action-for-role-or-state' }, { status: 409 });
}
