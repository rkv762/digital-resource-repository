import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { techListingCreateSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';

export const dynamic = 'force-dynamic';

// FR-7.1/7.2: Gallery is a module separate from the main taxonomy
// (TechnologyListing, not ContentItem) — no self-service provider account
// per SRS 2.3, so only Admin may create a listing, entering it on the
// provider's behalf.
//
// FR-7.9: listing visibility is member-only. GET is reachable at all only
// because this whole prefix sits behind lib/rbac.ts's `/api/gallery` guard
// (any authenticated login type) — middleware.ts already turns away an
// anonymous request before this handler ever runs; requestIdentity() below
// is the in-handler re-check matching every other guarded route's pattern.
export async function GET(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity) return NextResponse.json({ error: 'member-login-required' }, { status: 403 });

  const isPrivileged = identity.loginType !== 'MEMBER';
  const listings = await prisma.technologyListing.findMany({
    where: isPrivileged ? undefined : { state: 'PUBLISHED' },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json({ listings });
}

export async function POST(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = techListingCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  }

  const listing = await prisma.technologyListing.create({ data: { ...parsed.data, state: 'DRAFT' } });
  await recordAuditEvent({ actorId: identity.userId, action: 'gallery.create', targetType: 'TechnologyListing', targetId: listing.id, result: 'SUCCESS' });
  return NextResponse.json({ listing }, { status: 201 });
}
