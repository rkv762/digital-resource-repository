import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requestIdentity } from '@/lib/request-identity';
import { redactExpertProfileForViewer } from '@/lib/expert-consent';

export const dynamic = 'force-dynamic';

// FR-8.2/8.3/8.6/8.8: detail route — consent-redacted for a Member, full
// record for a privileged login; a withdrawn or unpublished profile 404s
// for a Member exactly like the Gallery detail route does.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  if (!identity) return NextResponse.json({ error: 'member-login-required' }, { status: 403 });

  const profile = await prisma.expertProfile.findUnique({ where: { id: params.id } });
  if (!profile) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  const isPrivileged = identity.loginType !== 'MEMBER';
  if (!isPrivileged && (profile.state !== 'PUBLISHED' || profile.consentWithdrawnAt)) {
    return NextResponse.json({ error: 'not-found' }, { status: 404 });
  }

  return NextResponse.json({ expert: isPrivileged ? profile : redactExpertProfileForViewer(profile as any) });
}
