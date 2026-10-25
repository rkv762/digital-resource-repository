import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { loginSchema } from '@/lib/validation';
import { verifyPassword, hashToken } from '@/lib/crypto';
import { applyFailedAttempt, isLockedOut, resetAfterSuccess } from '@/lib/lockout';
import { mfaRequiredForLoginType, generateEmailOtp, isMfaGloballyDisabled } from '@/lib/mfa';
import { sendMfaCodeEmail } from '@/lib/mail';
import { recordAuditEvent } from '@/lib/audit';
import { createSession, SESSION_COOKIE, DEVICE_COOKIE } from '@/lib/session';
import { authRateLimitBuckets, checkRateLimit, recordRateLimitAttempt } from '@/lib/rate-limit';

const MFA_CODE_TTL_MINUTES = 10;

// FR-1.7 (lockout/failed-attempt logging), FR-2.1 (four login types, one
// shared sign-in endpoint), FR-2.3 (concurrent-device limit for Member),
// FR-2.8 (MFA for Admin/Reviewer/Approver).
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input' }, { status: 400 });
  }
  const { userId, password, deviceId } = parsed.data;
  const ipAddress = req.headers.get('x-forwarded-for') ?? undefined;

  // SRS 5.3: general IP+account rate limit, on top of (not instead of)
  // FR-1.7's per-account lockout below — this one also blunts an attacker
  // rotating through many different account ids from one IP.
  const buckets = authRateLimitBuckets('login', ipAddress, userId);
  const rateLimit = await checkRateLimit(buckets);
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: 'too-many-requests' }, { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } });
  }
  await recordRateLimitAttempt(buckets);

  const user = await prisma.user.findUnique({ where: { userId } });
  if (!user) {
    await recordAuditEvent({ action: 'login.failed', targetType: 'User', result: 'FAILURE', ipAddress, metadata: { userId, reason: 'no-such-user' } });
    return NextResponse.json({ error: 'invalid-credentials' }, { status: 401 });
  }

  if (isLockedOut(user)) {
    await recordAuditEvent({ actorId: user.id, action: 'login.failed', targetType: 'User', targetId: user.id, result: 'FAILURE', ipAddress, metadata: { reason: 'locked-out' } });
    return NextResponse.json({ error: 'account-locked', lockedUntil: user.lockedUntil }, { status: 423 });
  }

  if (!user.isActive) {
    return NextResponse.json({ error: 'account-not-active' }, { status: 403 });
  }

  const passwordOk = await verifyPassword(password, user.passwordHash);
  if (!passwordOk) {
    // FR-1.7: log every failed attempt and lock after 5 consecutive failures.
    const next = applyFailedAttempt(user);
    await prisma.user.update({ where: { id: user.id }, data: next });
    await recordAuditEvent({ actorId: user.id, action: 'login.failed', targetType: 'User', targetId: user.id, result: 'FAILURE', ipAddress, metadata: { reason: 'bad-password' } });
    return NextResponse.json({ error: 'invalid-credentials' }, { status: 401 });
  }

  await prisma.user.update({ where: { id: user.id }, data: resetAfterSuccess() });

  // FR-2.8: MFA required for every Admin/Reviewer/Approver sign-in, unless
  // temporarily overridden (see lib/mfa.ts#isMfaGloballyDisabled) — every
  // time that override is actually exercised, it's audit-logged below so
  // there's a durable record of exactly which sign-ins skipped MFA and why.
  if (!isMfaGloballyDisabled() && (mfaRequiredForLoginType(user.loginType) || user.mfaEnabled)) {
    const code = generateEmailOtp();
    const challenge = await prisma.mfaChallenge.create({
      data: {
        userId: user.id,
        codeHash: hashToken(code),
        purpose: 'LOGIN',
        expiresAt: new Date(Date.now() + MFA_CODE_TTL_MINUTES * 60_000),
      },
    });
    await sendMfaCodeEmail(user.email, code);
    await recordAuditEvent({ actorId: user.id, action: 'login.mfa_challenge_issued', targetType: 'User', targetId: user.id, result: 'SUCCESS', ipAddress });
    return NextResponse.json({ status: 'mfa-required', challengeId: challenge.id });
  }

  const mfaWasBypassed = isMfaGloballyDisabled() && (mfaRequiredForLoginType(user.loginType) || user.mfaEnabled);

  const outcome = await createSession({ userId: user.id, loginType: user.loginType, deviceId, userAgent: req.headers.get('user-agent'), ipAddress });
  if ('blocked' in outcome) {
    return NextResponse.json({ error: 'device-limit-reached' }, { status: 409 });
  }

  if (mfaWasBypassed) {
    await recordAuditEvent({ actorId: user.id, action: 'login.mfa_bypassed_by_override', targetType: 'User', targetId: user.id, result: 'SUCCESS', sessionId: outcome.sessionId, ipAddress });
  }
  await recordAuditEvent({ actorId: user.id, action: 'login.success', targetType: 'User', targetId: user.id, result: 'SUCCESS', sessionId: outcome.sessionId, ipAddress });

  const res = NextResponse.json({ status: 'ok', loginType: user.loginType });
  res.cookies.set(SESSION_COOKIE, outcome.token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' });
  res.cookies.set(DEVICE_COOKIE, deviceId, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 365 });
  return res;
}
