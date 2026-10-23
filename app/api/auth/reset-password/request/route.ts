import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { resetRequestSchema } from '@/lib/validation';
import { verifyCaptcha } from '@/lib/captcha';
import { generateOpaqueToken, hashToken } from '@/lib/crypto';
import { sendPasswordResetEmail } from '@/lib/mail';
import { recordAuditEvent } from '@/lib/audit';
import { authRateLimitBuckets, checkRateLimit, recordRateLimitAttempt } from '@/lib/rate-limit';

const RESET_TOKEN_TTL_MINUTES = 60;

// FR-1.5/1.2: self-service, CAPTCHA-protected password reset, no further
// Admin verification. Always returns 202 regardless of whether the email
// matches an account, so the endpoint cannot be used to enumerate users.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = resetRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input' }, { status: 400 });
  }

  // SRS 5.3: IP + account rate limit on top of FR-1.2's CAPTCHA — this route
  // deliberately always returns 202 regardless of outcome (anti-enumeration),
  // so without a separate rate limit it could otherwise be hammered at high
  // volume to spam reset emails at a known or guessed address.
  const ipAddress = req.headers.get('x-forwarded-for') ?? undefined;
  const buckets = authRateLimitBuckets('reset', ipAddress, parsed.data.organisationEmail);
  const rateLimit = await checkRateLimit(buckets);
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: 'too-many-requests' }, { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } });
  }
  await recordRateLimitAttempt(buckets);

  const captcha = await verifyCaptcha(parsed.data.captchaToken);
  if (!captcha.success) {
    return NextResponse.json({ error: 'captcha-failed' }, { status: 400 });
  }

  const user = await prisma.user.findFirst({ where: { email: parsed.data.organisationEmail } });
  if (user) {
    const token = generateOpaqueToken();
    await prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60_000) },
    });
    const resetUrl = `${process.env.APP_BASE_URL ?? ''}/reset-password/confirm?token=${token}`;
    await sendPasswordResetEmail(user.email, resetUrl);
    await recordAuditEvent({ actorId: user.id, action: 'password_reset.requested', targetType: 'User', targetId: user.id, result: 'SUCCESS' });
  }

  return NextResponse.json({ status: 'if-account-exists-email-sent' }, { status: 202 });
}
