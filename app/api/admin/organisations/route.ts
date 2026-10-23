import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';

export const dynamic = 'force-dynamic';

// Small helper listing for Admin pages (e.g. app/admin/discom-work-listings/new)
// that need to pick a registered member Organisation by id — no equivalent
// endpoint existed before this phase; FR-8.9 needs it to create a
// DiscomWorkListing against a real organisationId rather than free text.
export async function GET(req: NextRequest) {
  const identity = requestIdentity(req);
  if (!identity || identity.loginType !== 'ADMIN') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const organisations = await prisma.organisation.findMany({
    select: { id: true, name: true, isDiscom: true },
    orderBy: { name: 'asc' },
  });
  return NextResponse.json({ organisations });
}
