import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { registerSchema } from '@/lib/validation';
import { validatePasswordPolicy } from '@/lib/password-policy';
import { verifyCaptcha } from '@/lib/captcha';
import { hashPassword } from '@/lib/crypto';
import { emailMatchesDomain, extractEmailDomain } from '@/lib/discom';
import { sendRegistrationPendingEmail } from '@/lib/mail';
import { recordAuditEvent } from '@/lib/audit';
import { authRateLimitBuckets, checkRateLimit, recordRateLimitAttempt } from '@/lib/rate-limit';

// FR-1.1/1.2/1.3/1.6: Member self-registration, CAPTCHA-protected, matched
// against the recognised-Discom master list, queued for Admin verification.
export async function POST(req: NextRequest) {
  const ipAddress = req.headers.get('x-forwarded-for') ?? undefined;

  // SRS 5.3: IP-based rate limit on registration, on top of (not instead of)
  // FR-1.2's CAPTCHA — CAPTCHA alone doesn't stop a slow, low-volume scripted
  // attempt from probing many Discom-domain combinations over time.
  const buckets = authRateLimitBuckets('register', ipAddress);
  const rateLimit = await checkRateLimit(buckets);
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: 'too-many-requests' }, { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } });
  }
  await recordRateLimitAttempt(buckets);

  const body = await req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid-input', details: parsed.error.flatten() }, { status: 400 });
  }
  const { organisationEmail, userId, password, organisationName } = parsed.data;

  const captcha = await verifyCaptcha(parsed.data.captchaToken);
  if (!captcha.success) {
    return NextResponse.json({ error: 'captcha-failed' }, { status: 400 });
  }

  const policy = validatePasswordPolicy(password);
  if (!policy.valid) {
    return NextResponse.json({ error: 'weak-password', details: policy.errors }, { status: 400 });
  }

  const domain = extractEmailDomain(organisationEmail);
  const recognised = await prisma.recognisedDiscom.findUnique({ where: { officialEmailDomain: domain } });
  if (!recognised || !emailMatchesDomain(organisationEmail, recognised.officialEmailDomain)) {
    // FR-1.3: Admin verifies the email/org belong to a genuine recognised Discom.
    // We still don't leak *why* beyond "not recognised" to avoid domain enumeration.
    return NextResponse.json({ error: 'discom-not-recognised' }, { status: 400 });
  }

  // FR-1.6: reject if that Discom already holds an active Member login.
  const existingOrg = await prisma.organisation.findUnique({
    where: { name: recognised.name },
    include: { user: true },
  });
  if (existingOrg?.user?.isActive) {
    return NextResponse.json({ error: 'discom-already-registered' }, { status: 409 });
  }

  const existingUserId = await prisma.user.findUnique({ where: { userId } });
  if (existingUserId) {
    return NextResponse.json({ error: 'user-id-taken' }, { status: 409 });
  }

  const passwordHash = await hashPassword(password);

  const organisation =
    existingOrg ??
    (await prisma.organisation.create({
      data: { name: recognised.name, officialEmailDomain: recognised.officialEmailDomain, registeredAt: new Date() },
    }));

  const user = await prisma.user.create({
    data: {
      loginType: 'MEMBER',
      userId,
      email: organisationEmail,
      passwordHash,
      organisationId: organisation.id,
      isActive: false, // FR-1.3: pending Admin verification
    },
  });

  await recordAuditEvent({
    actorId: user.id,
    action: 'registration.submitted',
    targetType: 'User',
    targetId: user.id,
    result: 'SUCCESS',
    metadata: { organisationEmail, submittedOrganisationName: organisationName, recognisedDiscomName: recognised.name },
  });

  await sendRegistrationPendingEmail(organisationEmail, userId);

  return NextResponse.json({ status: 'pending-admin-verification' }, { status: 201 });
}
