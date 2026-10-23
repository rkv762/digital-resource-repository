import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAuditEvent } from '@/lib/audit';
import { requestIdentity } from '@/lib/request-identity';

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  await prisma.recognisedDiscom.delete({ where: { id: params.id } }).catch(() => undefined);
  await recordAuditEvent({ actorId: identity?.userId, action: 'discom.removed', targetType: 'RecognisedDiscom', targetId: params.id, result: 'SUCCESS' });
  return NextResponse.json({ status: 'ok' });
}
