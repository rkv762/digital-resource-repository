import type { LoginType } from '@prisma/client';
import { prisma } from './prisma';
import { signSessionToken, verifySessionToken } from './auth-tokens';
import { decideSessionAdmission, idleTimeoutMinutes, isSessionIdleExpired } from './session-policy';

export const SESSION_COOKIE = 'drr_session';
export const DEVICE_COOKIE = 'drr_device';
const SESSION_TTL_SECONDS = 60 * 60 * 12; // absolute cap; idle timeout (FR-1.7) is enforced separately

/**
 * Creates a Session row and signed token for a successful sign-in, applying
 * the FR-2.3 concurrent-device limit for Member logins (five Members
 * concurrently per login ID; Admin/Reviewer/Approver are named individuals
 * and are not subject to this Member-specific cap per FR-2.2/FR-2.3).
 */
export async function createSession(params: {
  userId: string;
  loginType: LoginType;
  deviceId: string;
  userAgent?: string | null;
  ipAddress?: string | null;
}): Promise<{ token: string; sessionId: string } | { blocked: true }> {
  const { userId, loginType, deviceId, userAgent, ipAddress } = params;

  if (loginType === 'MEMBER') {
    const existingForDevice = await prisma.session.findFirst({
      where: { userId, deviceId, revokedAt: null, expiresAt: { gt: new Date() } },
    });

    if (existingForDevice) {
      // Re-authenticating on a device that already holds an active session
      // (re-login, token refresh, a second tab) must not count as a NEW
      // device against the FR-2.3 five-device cap, and must not leave the
      // old row dangling as a phantom "still active" session either — both
      // of those previously let repeated logins from one browser silently
      // accumulate session rows until the cap falsely tripped.
      await prisma.session.update({
        where: { id: existingForDevice.id },
        data: { revokedAt: new Date() },
      });
    } else {
      const otherActive = await prisma.session.findMany({
        where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true, issuedAt: true },
      });

      const policyConfig = await prisma.systemConfig.findUnique({
        where: { key: 'session.sixthDevicePolicy' },
      });
      const policy = (policyConfig?.value as string) === 'TERMINATE_OLDEST' ? 'TERMINATE_OLDEST' : 'BLOCK';

      const decision = decideSessionAdmission(otherActive, policy);
      if (!decision.admit) {
        return { blocked: true };
      }
      if (decision.revokeSessionId) {
        await prisma.session.update({
          where: { id: decision.revokeSessionId },
          data: { revokedAt: new Date() },
        });
      }
    }
  }

  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  const session = await prisma.session.create({
    data: { userId, deviceId, userAgent: userAgent ?? undefined, ipAddress: ipAddress ?? undefined, expiresAt },
  });

  const token = await signSessionToken(
    { sub: userId, loginType, sessionId: session.id, deviceId },
    SESSION_TTL_SECONDS,
  );

  return { token, sessionId: session.id };
}

/** Validates the session token against the live Session row (revocation + idle timeout, FR-1.7). */
export async function resolveSession(token: string | undefined) {
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const session = await prisma.session.findUnique({ where: { id: payload.sessionId } });
  if (!session || session.revokedAt || session.expiresAt < new Date()) return null;
  if (isSessionIdleExpired(session.lastSeenAt)) {
    await prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    return null;
  }

  await prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  return { payload, session };
}

export async function revokeSession(sessionId: string) {
  await prisma.session.update({ where: { id: sessionId }, data: { revokedAt: new Date() } }).catch(() => undefined);
}

export { idleTimeoutMinutes };
