import { cookies } from 'next/headers';
import type { LoginType } from '@prisma/client';
import { resolveSession, SESSION_COOKIE } from './session';

// Server Component counterpart to lib/optional-identity.ts (which takes a
// NextRequest, for route handlers). Reads the same cookie via next/headers
// for use in layouts/pages that render server-side nav/session state.
export async function getCurrentUser(): Promise<{ userId: string; loginType: LoginType } | null> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const resolved = await resolveSession(token).catch(() => null);
  if (!resolved) return null;
  return { userId: resolved.payload.sub, loginType: resolved.payload.loginType };
}
