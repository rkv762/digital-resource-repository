import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { recordAuditEvent } from '@/lib/audit';
import { applyTransition } from '@/lib/content-workflow-service';

// FR-4.1/FR-4.2: Member submits; every submission routes first to Admin
// (DRAFT/RETURNED -> SUBMITTED), whether freshly drafted or resubmitted
// after a Reviewer return.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'MEMBER') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const item = await prisma.contentItem.findUnique({ where: { id: params.id } });
  if (!item || item.submittedById !== identity.userId) {
    return NextResponse.json({ error: 'not-found' }, { status: 404 });
  }
  if (!item.rightsDeclaration) {
    return NextResponse.json({ error: 'rights-declaration-required' }, { status: 400 }); // FR-3.9 gate
  }

  try {
    const updated = await applyTransition({
      item,
      to: 'SUBMITTED',
      actorId: identity.userId,
      actorRole: 'MEMBER',
    });
    await recordAuditEvent({ actorId: identity.userId, action: 'content.submitted', targetType: 'ContentItem', targetId: item.id, result: 'SUCCESS' });
    return NextResponse.json({ item: updated });
  } catch (err) {
    return NextResponse.json({ error: 'invalid-transition', message: (err as Error).message }, { status: 409 });
  }
}
