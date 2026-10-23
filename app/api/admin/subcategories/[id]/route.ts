import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { subcategoryUpdateSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';
import { requestIdentity } from '@/lib/request-identity';

// FR-3.10: rename a Subcategory, or retire it (isActive: false) so it stops
// being offered to submitters without deleting its history — existing
// ContentItems keep their subcategoryId either way.
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  const body = await req.json().catch(() => null);
  const parsed = subcategoryUpdateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });

  const subcategory = await prisma.subcategory.update({ where: { id: params.id }, data: parsed.data }).catch(() => null);
  if (!subcategory) return NextResponse.json({ error: 'not-found' }, { status: 404 });

  await recordAuditEvent({
    actorId: identity?.userId,
    action: parsed.data.isActive === false ? 'subcategory.retired' : 'subcategory.updated',
    targetType: 'Subcategory',
    targetId: subcategory.id,
    result: 'SUCCESS',
  });
  return NextResponse.json({ subcategory });
}
