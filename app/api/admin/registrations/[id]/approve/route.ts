import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAuditEvent } from '@/lib/audit';
import { requestIdentity } from '@/lib/request-identity';
import { sendRegistrationApprovedEmail } from '@/lib/mail';

// FR-1.4: Admin activates the login as that Discom's single Member login and
// notifies the Discom at its registered email address.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  const user = await prisma.user.findUnique({ where: { id: params.id }, include: { organisation: true } });
  if (!user || user.loginType !== 'MEMBER') {
    return NextResponse.json({ error: 'not-found' }, { status: 404 });
  }

  // FR-1.6: re-check at approval time too — another Member for the same
  // Discom may have been approved in the meantime.
  if (user.organisationId) {
    const activeSibling = await prisma.user.findFirst({
      where: { organisationId: user.organisationId, isActive: true, id: { not: user.id } },
    });
    if (activeSibling) {
      return NextResponse.json({ error: 'discom-already-registered' }, { status: 409 });
    }
  }

  await prisma.user.update({ where: { id: user.id }, data: { isActive: true } });
  await prisma.organisation.update({ where: { id: user.organisationId! }, data: { verifiedAt: new Date() } }).catch(() => undefined);
  await recordAuditEvent({ actorId: identity?.userId, action: 'registration.approved', targetType: 'User', targetId: user.id, result: 'SUCCESS' });
  await sendRegistrationApprovedEmail(user.email, user.userId);

  return NextResponse.json({ status: 'ok' });
}
