import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recognisedDiscomSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';
import { requestIdentity } from '@/lib/request-identity';

// FR-1.6: Admin maintains the recognised-Discom master list (name + official
// email domain) used to verify registrations. middleware.ts already
// restricts /api/admin/** to the ADMIN login type.
export async function GET() {
  const discoms = await prisma.recognisedDiscom.findMany({ orderBy: { name: 'asc' } });
  return NextResponse.json({ discoms });
}

export async function POST(req: NextRequest) {
  const identity = requestIdentity(req);
  const body = await req.json().catch(() => null);
  const parsed = recognisedDiscomSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  }

  const discom = await prisma.recognisedDiscom.create({ data: parsed.data });
  await recordAuditEvent({ actorId: identity?.userId, action: 'discom.created', targetType: 'RecognisedDiscom', targetId: discom.id, result: 'SUCCESS' });
  return NextResponse.json({ discom }, { status: 201 });
}
