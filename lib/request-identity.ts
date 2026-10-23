import type { NextRequest } from 'next/server';
import type { LoginType } from '@prisma/client';

// Reads the identity middleware.ts stamped onto the request after verifying
// the session JWT. Only used inside routes middleware.ts already guards
// (/api/admin, /api/reviewer, /api/approver) — never trust these headers on
// an ungated route, since they'd otherwise be client-settable.
export function requestIdentity(req: NextRequest): { userId: string; loginType: LoginType } | null {
  const userId = req.headers.get('x-drr-user-id');
  const loginType = req.headers.get('x-drr-login-type') as LoginType | null;
  if (!userId || !loginType) return null;
  return { userId, loginType };
}
