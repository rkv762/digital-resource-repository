import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { resetConfirmSchema } from '@/lib/validation';
import { validatePasswordPolicy } from '@/lib/password-policy';
import { hashPassword, hashToken } from '@/lib/crypto';
import { resetAfterSuccess } from '@/lib/lockout';
import { recordAuditEvent } from '@/lib/audit';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = resetConfirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input' }, { status: 400 });
  }

  const policy = validatePasswordPolicy(parsed.data.password);
  if (!policy.valid) {
    return NextResponse.json({ error: 'weak-password', details: policy.errors }, { status: 400 });
  }

  const tokenHash = hashToken(parsed.data.token);
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
  if (!record || record.usedAt || record.expiresAt < new Date()) {
    return NextResponse.json({ error: 'token-invalid-or-expired' }, { status: 400 });
  }

  const passwordHash = await hashPassword(parsed.data.password);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash, passwordUpdatedAt: new Date(), ...resetAfterSuccess() },
    }),
    prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
  ]);

  await recordAuditEvent({ actorId: record.userId, action: 'password_reset.completed', targetType: 'User', targetId: record.userId, result: 'SUCCESS' });

  return NextResponse.json({ status: 'ok' });
}
