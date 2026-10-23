import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// Pre-existing FR-1 bug found while building this phase: without this, Next
// tries to statically prerender this GET route at build time (no request,
// no DATABASE_URL in a build-only context) and `next build` fails. Minimal
// fix per this phase's instructions — same fix applied to this phase's own
// new GET routes.
export const dynamic = 'force-dynamic';

// FR-1.3: Admin verification queue — pending Member registrations.
export async function GET() {
  const pending = await prisma.user.findMany({
    where: { loginType: 'MEMBER', isActive: false },
    include: { organisation: true },
    orderBy: { createdAt: 'asc' },
  });
  return NextResponse.json({ pending });
}
