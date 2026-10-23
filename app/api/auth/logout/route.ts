import { NextRequest, NextResponse } from 'next/server';
import { resolveSession, revokeSession, SESSION_COOKIE } from '@/lib/session';

export async function POST(req: NextRequest) {
  const resolved = await resolveSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (resolved) {
    await revokeSession(resolved.session.id);
  }
  const res = NextResponse.json({ status: 'ok' });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
