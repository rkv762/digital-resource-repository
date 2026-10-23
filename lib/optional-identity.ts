import type { NextRequest } from 'next/server';
import type { LoginType } from '@prisma/client';
import { resolveSession, SESSION_COOKIE } from './session';

// FR-5/FR-6/FR-13: search, browse, item-detail, download and stream are
// reachable anonymously (FR-13.5) but behave differently for a logged-in
// viewer (FR-3.3 field visibility, FR-6.6 Restricted-item access). These
// routes are deliberately NOT in middleware.ts's ROUTE_ROLE_GUARDS (that
// list is for routes that *require* a specific role; these require none),
// so unlike lib/request-identity.ts's trusted-header read, this resolves
// the session directly against the DB — the same check middleware.ts does
// for guarded routes, just made optional instead of mandatory here.
export async function optionalIdentity(req: NextRequest): Promise<{ userId: string; loginType: LoginType } | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const resolved = await resolveSession(token).catch(() => null);
  if (!resolved) return null;
  return { userId: resolved.payload.sub, loginType: resolved.payload.loginType };
}
