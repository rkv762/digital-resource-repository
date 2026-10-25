import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

// FR-1.1: public, read-only, name-only list of recognised Discoms, so the
// anonymous Member Registration page (app/(public)/register/page.tsx) can
// offer a dropdown instead of a free-text field. Deliberately returns only
// `name` — officialEmailDomain isn't needed client-side (the server still
// does the real domain match in app/api/auth/register/route.ts) and
// publishing the full domain list is unnecessary exposure for no UX benefit.
export async function GET() {
  const discoms = await prisma.recognisedDiscom.findMany({
    select: { name: true },
    orderBy: { name: 'asc' },
  });
  return NextResponse.json({ discoms: discoms.map((d) => d.name) });
}
