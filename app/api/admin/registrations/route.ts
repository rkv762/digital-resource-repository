import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// FR-1.3: Admin verification queue — pending Member registrations.
export async function GET() {
  const pending = await prisma.user.findMany({
    where: { loginType: 'MEMBER', isActive: false },
    include: { organisation: true },
    orderBy: { createdAt: 'asc' },
  });
  return NextResponse.json({ pending });
}
