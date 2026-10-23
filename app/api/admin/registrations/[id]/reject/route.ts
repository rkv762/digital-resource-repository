import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAuditEvent } from '@/lib/audit';
import { requestIdentity } from '@/lib/request-identity';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  const user = await prisma.user.findUnique({ where: { id: params.id } });
  if (!user || user.loginType !== 'MEMBER' || user.isActive) {
    return NextResponse.json({ error: 'not-found' }, { status: 404 });
  }

  await prisma.user.delete({ where: { id: user.id } });
  await recordAuditEvent({ actorId: identity?.userId, action: 'registration.rejected', targetType: 'User', targetId: user.id, result: 'SUCCESS' });
  return NextResponse.json({ status: 'ok' });
}
