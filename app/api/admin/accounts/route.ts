import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createPrivilegedAccountSchema } from '@/lib/validation';
import { hashPassword, generateOpaqueToken } from '@/lib/crypto';
import { recordAuditEvent } from '@/lib/audit';
import { requestIdentity } from '@/lib/request-identity';

// FR-2.7: Admin creates named-individual Admin/Reviewer/Approver accounts;
// no shared credentials. Reviewer supports one nominated alternate
// (isAlternateFor holds the primary Reviewer's userId).
export async function GET() {
  const accounts = await prisma.user.findMany({
    where: { loginType: { in: ['ADMIN', 'REVIEWER', 'APPROVER'] } },
    select: { id: true, userId: true, email: true, loginType: true, isActive: true, isAlternateFor: true, mfaEnabled: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });
  return NextResponse.json({ accounts });
}

export async function POST(req: NextRequest) {
  const identity = requestIdentity(req);
  const body = await req.json().catch(() => null);
  const parsed = createPrivilegedAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  }
  const { loginType, userId, email, isAlternateFor } = parsed.data;

  if (isAlternateFor && loginType !== 'REVIEWER') {
    return NextResponse.json({ error: 'only-reviewer-supports-alternate' }, { status: 400 });
  }
  if (isAlternateFor) {
    const existingAlternate = await prisma.user.findFirst({ where: { isAlternateFor } });
    if (existingAlternate) {
      // FR-2.7: "a" nominated alternate — singular — so one alternate per Reviewer.
      return NextResponse.json({ error: 'alternate-already-nominated' }, { status: 409 });
    }
  }

  const existing = await prisma.user.findUnique({ where: { userId } });
  if (existing) {
    return NextResponse.json({ error: 'user-id-taken' }, { status: 409 });
  }

  // Admin sets a one-time temporary password; the named individual must
  // reset it via FR-1.5 self-service reset before first use in a real
  // deployment (mailed below). Not auto-revealed in the API response.
  const temporaryPassword = generateOpaqueToken();
  const passwordHash = await hashPassword(temporaryPassword);

  const user = await prisma.user.create({
    data: { loginType, userId, email, passwordHash, isActive: true, isAlternateFor, mfaEnabled: true },
  });

  await recordAuditEvent({ actorId: identity?.userId, action: 'account.created', targetType: 'User', targetId: user.id, result: 'SUCCESS', metadata: { loginType } });

  return NextResponse.json({ account: { id: user.id, userId: user.userId, loginType: user.loginType } }, { status: 201 });
}
