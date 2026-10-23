import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { memberWebsiteLinkSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';

export const dynamic = 'force-dynamic';

// FR-8.7: direct website link to every member Discom + every other member
// organisation, Admin-maintained. There is no workflow state on
// MemberWebsiteLink (it's a maintained directory, not reviewed content —
// the SRS does not ask for FR-4-style review on this specific list, unlike
// the work listings below), so Admin CRUD is immediate. FR-8.8: GET is
// member-only like everything else in this module.
export async function GET(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity) return NextResponse.json({ error: 'member-login-required' }, { status: 403 });

  const links = await prisma.memberWebsiteLink.findMany({ orderBy: { organisationName: 'asc' } });
  return NextResponse.json({ links });
}

export async function POST(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const parsed = memberWebsiteLinkSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });

  const link = await prisma.memberWebsiteLink.create({ data: parsed.data });
  await recordAuditEvent({ actorId: identity.userId, action: 'goToDiscomPartner.websiteLink.create', targetType: 'MemberWebsiteLink', targetId: link.id, result: 'SUCCESS' });
  return NextResponse.json({ link }, { status: 201 });
}
