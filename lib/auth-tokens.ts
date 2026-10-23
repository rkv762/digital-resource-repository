import { SignJWT, jwtVerify } from 'jose';
import type { LoginType } from '@prisma/client';

// Session JWT: carries identity only; the authoritative session record
// (device limit, revocation, idle timeout) lives in the Session table.
// See lib/session.ts.

export interface SessionTokenPayload {
  sub: string; // User.id
  loginType: LoginType;
  sessionId: string; // Session.id
  deviceId: string;
}

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be set and at least 32 characters long');
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(payload: SessionTokenPayload, expiresInSeconds: number): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + expiresInSeconds)
    .sign(getSecret());
}

export async function verifySessionToken(token: string): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload as unknown as SessionTokenPayload;
  } catch {
    return null;
  }
}
