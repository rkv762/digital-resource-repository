import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { financialInterestDeclarationSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';

export const dynamic = 'force-dynamic';

// FR-7.7: the Reviewer or Approver records their own "no financial interest"
// declaration here, as a deliberate, separate, affirmative action — never a
// default-checked box — before lib/gallery-financial-interest.ts's hard gate
// lets them act on the listing at all (app/api/gallery/[id]/action/route.ts
// re-derives the persisted boolean, never trusting anything the client
// sends on the action call itself).
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity || (identity.loginType !== 'REVIEWER' && identity.loginType !== 'APPROVER')) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = financialInterestDeclarationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  }

  const listing = await prisma.technologyListing.findUnique({ where: { id: params.id } });
  if (!listing) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  const field = identity.loginType === 'REVIEWER' ? 'financialInterestDeclaredByReviewer' : 'financialInterestDeclaredByApprover';
  const updated = await prisma.technologyListing.update({ where: { id: listing.id }, data: { [field]: true } });
  await recordAuditEvent({
    actorId: identity.userId,
    action: 'gallery.financialInterestDeclared',
    targetType: 'TechnologyListing',
    targetId: listing.id,
    result: 'SUCCESS',
  });
  return NextResponse.json({ listing: updated });
}
