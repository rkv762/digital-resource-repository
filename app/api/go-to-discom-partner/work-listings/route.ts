import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { discomWorkListingCreateSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';

export const dynamic = 'force-dynamic';

// FR-8.9: Discom name, area of work (research/pilot/deployment/other), work
// title, point of contact email (Appendix E) — Admin enters on the Discom's
// behalf. FR-8.10: same FR-4-style workflow as the other modules in this
// phase (see app/api/go-to-discom-partner/work-listings/[id]/action/route.ts).
export async function GET(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity) return NextResponse.json({ error: 'member-login-required' }, { status: 403 });

  const isPrivileged = identity.loginType !== 'MEMBER';
  const listings = await prisma.discomWorkListing.findMany({
    where: isPrivileged ? undefined : { state: 'PUBLISHED' },
    include: { organisation: true },
    orderBy: { updatedAt: 'desc' },
  });
  return NextResponse.json({ listings });
}

export async function POST(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const parsed = discomWorkListingCreateSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });

  const listing = await prisma.discomWorkListing.create({ data: { ...parsed.data, state: 'DRAFT' } });
  await recordAuditEvent({ actorId: identity.userId, action: 'goToDiscomPartner.workListing.create', targetType: 'DiscomWorkListing', targetId: listing.id, result: 'SUCCESS' });
  return NextResponse.json({ listing }, { status: 201 });
}
