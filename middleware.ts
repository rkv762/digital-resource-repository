import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken } from '@/lib/auth-tokens';
import { roleGuardForPath } from '@/lib/rbac';
import { SESSION_COOKIE } from '@/lib/session';

// SRS 5.3 (Security, OWASP ASVS L2): CSP now lives here, not in
// next.config.mjs's static headers(), because a nonce MUST be generated
// per-request — next.config.mjs's headers() runs once at build/config
// time, so it can never produce a per-request value.
//
// Why a nonce at all: Next.js's App Router injects its own inline
// <script> tags into every page (streaming/hydration payloads) — this is
// framework-required, not something this app's own code adds. A
// script-src with no 'unsafe-inline' and no nonce blocks those outright,
// which breaks ALL client-side interactivity site-wide (confirmed live:
// every button's onClick silently did nothing in production, because
// hydration itself never completed — the browser console showed CSP
// violations on Next.js's own inline bootstrap scripts). This was never
// caught locally because the dev-mode branch below already carried
// 'unsafe-inline', masking it; it only surfaced once deployed with the
// strict production policy actually enforced.
//
// Fix (Next.js's own documented pattern): 'nonce-<random>' plus
// 'strict-dynamic' in script-src. 'strict-dynamic' propagates trust from
// an already-nonce'd script to any script THAT script subsequently loads
// or creates (including via document.createElement('script') +
// appendChild — exactly how components/TurnstileWidget.tsx loads
// Turnstile's script, and how Next.js's own chunk loader works) — so
// neither needs its own explicit nonce. Browsers that understand
// 'strict-dynamic' ignore plain host-source entries ('self',
// challenges.cloudflare.com) in the same directive by spec; they're kept
// anyway as a graceful-degradation fallback for older browsers that don't
// support nonce/strict-dynamic at all.
const storageOrigin = (() => {
  try {
    return process.env.S3_ENDPOINT ? new URL(process.env.S3_ENDPOINT).origin : null;
  } catch {
    return null;
  }
})();

const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';
const captchaEnabled = !!process.env.NEXT_PUBLIC_CAPTCHA_SITE_KEY;
const isDev = process.env.NODE_ENV !== 'production';

function buildCsp(nonce: string): string {
  return [
    "default-src 'self'",
    isDev
      ? `script-src 'self' 'unsafe-eval' 'unsafe-inline'${captchaEnabled ? ` ${TURNSTILE_ORIGIN}` : ''}`
      : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${captchaEnabled ? ` ${TURNSTILE_ORIGIN}` : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data:${storageOrigin ? ` ${storageOrigin}` : ''}`,
    "font-src 'self'",
    `media-src 'self'${storageOrigin ? ` ${storageOrigin}` : ''}`,
    `connect-src 'self'${storageOrigin ? ` ${storageOrigin}` : ''}${captchaEnabled ? ` ${TURNSTILE_ORIGIN}` : ''}`,
    `frame-src 'self'${storageOrigin ? ` ${storageOrigin}` : ''}${captchaEnabled ? ` ${TURNSTILE_ORIGIN}` : ''}`,
    "frame-ancestors 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    'upgrade-insecure-requests',
  ].join('; ');
}

// FR-2.1/2.4/2.6: gate /admin, /reviewer, /approver (and the never-linked
// /admin/internal) by LoginType. Session liveness (revocation, idle
// timeout) is re-checked inside each API route via lib/session.resolveSession
// against the DB, since middleware (Edge runtime) cannot use Prisma here;
// this check is the coarse, fast first gate.
// Interim mitigation for GHSA-ffhc-5mcf-pf4q (Next.js App Router + CSP
// nonce stored-XSS behind a shared cache): every Next.js 14.2.x release up
// to at least 14.2.35 (the latest at the time this was found, confirmed via
// `npm audit`) ships this bug; the only real fixes are 15.5.16+/16.2.5+,
// a major-version jump out of scope to do blind mid-session. The advisory's
// own documented interim mitigation — strip any inbound
// Content-Security-Policy-family request header from untrusted traffic
// before it reaches Next's internals — costs nothing and directly closes
// the described vector (a malformed/attacker-supplied CSP-related request
// header reflected unsafely into cached HTML), independent of this app's
// own nonce (generated fresh per-request via crypto.randomUUID() below,
// never derived from anything client-supplied).
const INBOUND_HEADERS_TO_STRIP = ['content-security-policy', 'content-security-policy-report-only'];

export async function middleware(req: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildCsp(nonce);

  const { pathname } = req.nextUrl;
  const guardPath = pathname.startsWith('/api/') ? pathname.slice('/api'.length) : pathname;
  const guard = roleGuardForPath(guardPath);

  function withCsp(res: NextResponse): NextResponse {
    res.headers.set('Content-Security-Policy', csp);
    res.headers.set('x-nonce', nonce);
    return res;
  }

  function sanitizedRequestHeaders(): Headers {
    const requestHeaders = new Headers(req.headers);
    for (const name of INBOUND_HEADERS_TO_STRIP) requestHeaders.delete(name);
    return requestHeaders;
  }

  if (!guard) {
    const requestHeaders = sanitizedRequestHeaders();
    requestHeaders.set('x-nonce', nonce);
    return withCsp(NextResponse.next({ request: { headers: requestHeaders } }));
  }

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const payload = token ? await verifySessionToken(token) : null;

  if (!payload || !guard.allowed.includes(payload.loginType)) {
    const isApi = pathname.startsWith('/api/');
    if (isApi) {
      return withCsp(NextResponse.json({ error: 'forbidden' }, { status: 403 }));
    }
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('next', pathname);
    return withCsp(NextResponse.redirect(loginUrl));
  }

  const requestHeaders = sanitizedRequestHeaders();
  requestHeaders.set('x-drr-user-id', payload.sub);
  requestHeaders.set('x-drr-login-type', payload.loginType);
  requestHeaders.set('x-nonce', nonce);
  return withCsp(NextResponse.next({ request: { headers: requestHeaders } }));
}

export const config = {
  // Broadened from the original role-guarded-paths-only list to every
  // route except static assets — the nonce/CSP header above has to apply
  // site-wide (every page needs its hydration scripts to run), not just
  // the role-guarded ones. The role-guard logic itself still only acts
  // when roleGuardForPath() returns a match, same as before; this matcher
  // change only widens where the CSP nonce gets attached.
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff|woff2|map)$).*)'],
};
