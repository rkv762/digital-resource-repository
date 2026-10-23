import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { toJsonSafe } from '@/lib/json-safe';

export const dynamic = 'force-dynamic';

// FR-7.9: a Member only ever sees a PUBLISHED listing; privileged logins see
// any state (needed to work the queue). A non-published listing requested
// by a Member 404s rather than revealing that a draft/under-review entry
// with this id exists at all.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity) return NextResponse.json({ error: 'member-login-required' }, { status: 403 });

  const listing = await prisma.technologyListing.findUnique({ where: { id: params.id }, include: { files: true } });
  if (!listing) return NextResponse.json({ error: 'not-found' }, { status: 404 });
  if (identity.loginType === 'MEMBER' && listing.state !== 'PUBLISHED') {
    return NextResponse.json({ error: 'not-found' }, { status: 404 });
  }

  return NextResponse.json(toJsonSafe({ listing }));
}
