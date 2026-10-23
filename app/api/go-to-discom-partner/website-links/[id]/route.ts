import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { memberWebsiteLinkSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const parsed = memberWebsiteLinkSchema.partial().safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input' }, { status: 400 });

  const link = await prisma.memberWebsiteLink.update({ where: { id: params.id }, data: parsed.data }).catch(() => null);
  if (!link) return NextResponse.json({ error: 'not-found' }, { status: 404 });
  await recordAuditEvent({ actorId: identity.userId, action: 'goToDiscomPartner.websiteLink.update', targetType: 'MemberWebsiteLink', targetId: link.id, result: 'SUCCESS' });
  return NextResponse.json({ link });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  await prisma.memberWebsiteLink.delete({ where: { id: params.id } }).catch(() => null);
  await recordAuditEvent({ actorId: identity.userId, action: 'goToDiscomPartner.websiteLink.delete', targetType: 'MemberWebsiteLink', targetId: params.id, result: 'SUCCESS' });
  return NextResponse.json({ ok: true });
}
