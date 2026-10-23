import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { mfaVerifySchema } from '@/lib/validation';
import { hashToken } from '@/lib/crypto';
import { recordAuditEvent } from '@/lib/audit';
import { createSession, SESSION_COOKIE, DEVICE_COOKIE } from '@/lib/session';
import { z } from 'zod';

const bodySchema = mfaVerifySchema.extend({ deviceId: z.string().trim().min(8).max(128) });

// Second step of FR-2.8 MFA sign-in: consumes the one-time email code (or,
// in a later phase, a TOTP token via lib/mfa.verifyTotp) and issues the
// session only once it checks out.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input' }, { status: 400 });
  }
  const { challengeId, code, deviceId } = parsed.data;

  const challenge = await prisma.mfaChallenge.findUnique({ where: { id: challengeId } });
  if (!challenge || challenge.consumedAt || challenge.expiresAt < new Date()) {
    return NextResponse.json({ error: 'challenge-expired' }, { status: 400 });
  }
  if (challenge.codeHash !== hashToken(code)) {
    await recordAuditEvent({ actorId: challenge.userId, action: 'login.mfa_failed', targetType: 'User', targetId: challenge.userId, result: 'FAILURE' });
    return NextResponse.json({ error: 'invalid-code' }, { status: 401 });
  }

  await prisma.mfaChallenge.update({ where: { id: challenge.id }, data: { consumedAt: new Date() } });

  const user = await prisma.user.findUnique({ where: { id: challenge.userId } });
  if (!user) {
    return NextResponse.json({ error: 'invalid-credentials' }, { status: 401 });
  }

  const outcome = await createSession({ userId: user.id, loginType: user.loginType, deviceId, userAgent: req.headers.get('user-agent') });
  if ('blocked' in outcome) {
    return NextResponse.json({ error: 'device-limit-reached' }, { status: 409 });
  }

  await recordAuditEvent({ actorId: user.id, action: 'login.success', targetType: 'User', targetId: user.id, result: 'SUCCESS', sessionId: outcome.sessionId });

  const res = NextResponse.json({ status: 'ok', loginType: user.loginType });
  res.cookies.set(SESSION_COOKIE, outcome.token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' });
  res.cookies.set(DEVICE_COOKIE, deviceId, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 365 });
  return res;
}
