import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { reassessSchema } from '@/lib/validation';
import { applyReassessmentOutcome } from '@/lib/review-schedule';
import { applyTransition } from '@/lib/content-workflow-service';
import { recordAuditEvent } from '@/lib/audit';

// FR-10.3: the two reassessment outcomes for an item surfaced by the
// Due-for-Review query (FR-10.2). RETAIN_AS_CURRENT proposes a fresh
// next-review date (still subject to Approver countersignature, FR-4.7).
// ROUTE_FOR_UPDATE re-enters the FR-4 workflow for update/republication.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const parsed = reassessSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });

  const item = await prisma.contentItem.findUnique({ where: { id: params.id } });
  if (!item) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  const outcome = applyReassessmentOutcome(parsed.data.outcome, {
    newNextReviewDate: parsed.data.newNextReviewDate ? new Date(parsed.data.newNextReviewDate) : undefined,
  });

  if (!outcome.routeToWorkflow) {
    const updated = await prisma.contentItem.update({
      where: { id: item.id },
      data: { nextReviewDate: outcome.nextReviewDate, nextReviewDateCountersigned: outcome.nextReviewDateCountersigned },
    });
    await recordAuditEvent({ actorId: identity.userId, action: 'content.reassessed.retained', targetType: 'ContentItem', targetId: item.id, result: 'SUCCESS' });
    return NextResponse.json({ item: updated });
  }

  try {
    const updated = await applyTransition({
      item,
      to: outcome.targetState,
      actorId: identity.userId,
      actorRole: 'ADMIN',
      comment: parsed.data.comment ?? 'Reassessment: routed for update/republication (FR-10.3)',
    });
    await recordAuditEvent({ actorId: identity.userId, action: 'content.reassessed.routedForUpdate', targetType: 'ContentItem', targetId: item.id, result: 'SUCCESS' });
    return NextResponse.json({ item: updated });
  } catch (err) {
    return NextResponse.json({ error: 'reassess-failed', message: (err as Error).message }, { status: 409 });
  }
}
