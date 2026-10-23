import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken } from '@/lib/auth-tokens';
import { roleGuardForPath } from '@/lib/rbac';
import { SESSION_COOKIE } from '@/lib/session';

// FR-2.1/2.4/2.6: gate /admin, /reviewer, /approver (and the never-linked
// /admin/internal) by LoginType. Session liveness (revocation, idle
// timeout) is re-checked inside each API route via lib/session.resolveSession
// against the DB, since middleware (Edge runtime) cannot use Prisma here;
// this check is the coarse, fast first gate.
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const guardPath = pathname.startsWith('/api/') ? pathname.slice('/api'.length) : pathname;
  const guard = roleGuardForPath(guardPath);
  if (!guard) return NextResponse.next();

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const payload = token ? await verifySessionToken(token) : null;

  if (!payload || !guard.allowed.includes(payload.loginType)) {
    const isApi = pathname.startsWith('/api/');
    if (isApi) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    }
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-drr-user-id', payload.sub);
  requestHeaders.set('x-drr-login-type', payload.loginType);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/reviewer/:path*',
    '/approver/:path*',
    '/submit/:path*',
    '/api/admin/:path*',
    '/api/reviewer/:path*',
    '/api/approver/:path*',
    '/api/content/:path*',
    // FR-7.9/FR-8.5/FR-8.8/FR-13.6: member-only gate for Tech Gallery,
    // Experts and Go-To Discom Partner (pages + API) — see lib/rbac.ts.
    '/gallery/:path*',
    '/experts/:path*',
    '/go-to-discom-partner/:path*',
    '/api/gallery/:path*',
    '/api/experts/:path*',
    '/api/go-to-discom-partner/:path*',
  ],
};
