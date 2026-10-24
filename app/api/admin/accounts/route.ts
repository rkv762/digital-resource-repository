import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createPrivilegedAccountSchema } from '@/lib/validation';
import { hashPassword, generateOpaqueToken, hashToken } from '@/lib/crypto';
import { recordAuditEvent } from '@/lib/audit';
import { requestIdentity } from '@/lib/request-identity';
import { sendPasswordResetEmail } from '@/lib/mail';

const RESET_TOKEN_TTL_MINUTES = 60;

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

  // The account is created with an unusable random password hash (never
  // revealed to anyone, not even the Admin creating it) and immediately
  // sent a real FR-1.5 password-reset link, the same mechanism and same
  // Resend-backed delivery path as the self-service "Forgot your
  // password?" flow — the named individual sets their own real password
  // on first use rather than this app ever handling/transmitting one on
  // their behalf. (Previously this generated a "temporary password" that
  // was hashed and then genuinely discarded — never emailed, never shown
  // anywhere — making every newly created account unreachable except by
  // separately using the unrelated self-service reset flow by hand.)
  const unusablePasswordHash = await hashPassword(generateOpaqueToken());

  const user = await prisma.user.create({
    data: { loginType, userId, email, passwordHash: unusablePasswordHash, isActive: true, isAlternateFor, mfaEnabled: true },
  });

  const resetToken = generateOpaqueToken();
  await prisma.passwordResetToken.create({
    data: { userId: user.id, tokenHash: hashToken(resetToken), expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60_000) },
  });
  const resetUrl = `${process.env.APP_BASE_URL ?? ''}/reset-password/confirm?token=${resetToken}`;
  // Always labelled with the userId: this new account's email may already
  // be shared with another account (see the reset-request route's own
  // comment on why User.email is deliberately not unique), so the
  // recipient needs to be able to tell this link apart from others.
  await sendPasswordResetEmail(user.email, resetUrl, user.userId);

  await recordAuditEvent({ actorId: identity?.userId, action: 'account.created', targetType: 'User', targetId: user.id, result: 'SUCCESS', metadata: { loginType } });

  return NextResponse.json({ account: { id: user.id, userId: user.userId, loginType: user.loginType } }, { status: 201 });
}
