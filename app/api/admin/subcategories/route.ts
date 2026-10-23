import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { subcategoryCreateSchema } from '@/lib/validation';
import { recordAuditEvent } from '@/lib/audit';
import { requestIdentity } from '@/lib/request-identity';

export const dynamic = 'force-dynamic';

// FR-3.10: Admin adds Subcategories without a redeploy. middleware.ts
// already restricts /api/admin/** to ADMIN.
export async function GET() {
  const subcategories = await prisma.subcategory.findMany({ orderBy: [{ module: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }] });
  return NextResponse.json({ subcategories });
}

export async function POST(req: NextRequest) {
  const identity = requestIdentity(req);
  const body = await req.json().catch(() => null);
  const parsed = subcategoryCreateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });

  const subcategory = await prisma.subcategory.create({ data: parsed.data }).catch((e) => {
    throw e;
  });
  await recordAuditEvent({ actorId: identity?.userId, action: 'subcategory.created', targetType: 'Subcategory', targetId: subcategory.id, result: 'SUCCESS' });
  return NextResponse.json({ subcategory }, { status: 201 });
}
