import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { recordAuditEvent } from '@/lib/audit';
import { requestIdentity } from '@/lib/request-identity';

const patchSchema = z.object({ isActive: z.boolean().optional(), isAlternateFor: z.string().nullable().optional() });

// FR-2.7: Admin deactivates or reassigns Admin/Reviewer/Approver accounts.
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const identity = requestIdentity(req);
  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input' }, { status: 400 });
  }

  const account = await prisma.user.findUnique({ where: { id: params.id } });
  if (!account || account.loginType === 'MEMBER') {
    return NextResponse.json({ error: 'not-found' }, { status: 404 });
  }

  const updated = await prisma.user.update({ where: { id: account.id }, data: parsed.data });
  await recordAuditEvent({ actorId: identity?.userId, action: 'account.updated', targetType: 'User', targetId: account.id, result: 'SUCCESS', metadata: parsed.data });

  return NextResponse.json({ account: { id: updated.id, userId: updated.userId, isActive: updated.isActive, isAlternateFor: updated.isAlternateFor } });
}
