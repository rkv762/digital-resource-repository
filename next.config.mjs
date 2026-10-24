/** @type {import('next').NextConfig} */

// SRS 5.3 (Security, OWASP ASVS L2): baseline HTTP security headers applied
// to every response. See docs/security-review-checklist.md for the full
// ASVS mapping and what still needs a live pen test to verify.
//
// CSP notes (documented per the task brief rather than left implicit):
// - This app ships no third-party scripts, fonts or CDN assets anywhere in
//   app/components/lib (verified by inspection — Tailwind is compiled at
//   build time into globals.css, not loaded from a CDN), so script-src and
//   style-src can both be scoped to 'self' with no external origins at all.
// - 'unsafe-inline' is kept ONLY on style-src, because Next.js's App Router
//   itself injects inline <style> tags for its own streaming/error-overlay
//   machinery in some configurations; there is no inline *script* anywhere
//   in this app's own code, so script-src has no 'unsafe-inline' and no
//   'unsafe-eval'. If a future phase adds next/script or an analytics
//   snippet, this is the one place to extend script-src, not somewhere ad hoc.
// - frame-src/frame-ancestors: frame-ancestors stays 'self' only (clickjacking
//   defence — nothing should ever frame this app). frame-src, img-src,
//   media-src and connect-src ALSO need the S3-compatible storage origin
//   below — CORRECTING an earlier assumption here that FR-6.6's PDF/image/
//   video/audio routes (app/api/items/[id]/stream, .../download,
//   app/api/gallery/[id]/files/[fileId]) stay same-origin: they 302-redirect
//   to a short-lived presigned URL on the OBJECT STORE's own origin
//   (lib/storage.ts), and the browser's <img>/<video>/<audio>/<iframe>
//   re-checks CSP against that redirect target too, under the SAME directive
//   as the original request. Direct browser uploads (FR-3.12, a presigned
//   PUT from app/(member)/submit/page.tsx straight to storage, never
//   through this app's own server) hit the identical rule under connect-src.
//   Without the storage origin here, every one of those silently fails —
//   this was a real bug, not a hypothetical: see docs/implementation-status.md.
const storageOrigin = (() => {
  try {
    return process.env.S3_ENDPOINT ? new URL(process.env.S3_ENDPOINT).origin : null;
  } catch {
    return null;
  }
})();

// FR-1.2: Cloudflare Turnstile's widget (components/TurnstileWidget.tsx)
// loads a script from, and renders its challenge inside an iframe served
// by, challenges.cloudflare.com — the one deliberate exception to this
// file's "no third-party origins" rule above, and only added when the
// widget is actually configured (NEXT_PUBLIC_CAPTCHA_SITE_KEY set), so a
// deployment that doesn't use Turnstile keeps the stricter default policy.
const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';
const captchaEnabled = !!process.env.NEXT_PUBLIC_CAPTCHA_SITE_KEY;

// Dev-mode carve-out: Next.js's own dev tooling (Fast Refresh/HMR) evals
// code and injects inline bootstrap scripts into the page, which a
// no-'unsafe-eval'/no-'unsafe-inline' script-src blocks outright — the app
// fails to mount at all in `next dev` (blank page, EvalError in the
// console) under the strict production policy below. This widening applies
// ONLY when NODE_ENV !== 'production' (i.e. never in a real deployment,
// where `next build`/`next start` always runs with NODE_ENV=production) —
// see docs/security-review-checklist.md for the production-only ASVS claim.
const isDev = process.env.NODE_ENV !== 'production';

const CSP_DIRECTIVES = [
  "default-src 'self'",
  isDev
    ? `script-src 'self' 'unsafe-eval' 'unsafe-inline'${captchaEnabled ? ` ${TURNSTILE_ORIGIN}` : ''}`
    : `script-src 'self'${captchaEnabled ? ` ${TURNSTILE_ORIGIN}` : ''}`,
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

const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: CSP_DIRECTIVES },
  // Legacy-browser fallback for frame-ancestors above — SAMEORIGIN, not DENY,
  // for the identical SCORM/Office-preview same-origin-iframe reason.
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // No camera/mic/geolocation/payment feature anywhere in this app.
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  // SRS 2.4/4.4: HTTPS-only in production. This header is only meaningful
  // when the app is actually served over HTTPS by a real TLS-terminating
  // load balancer/reverse proxy in front of it (see
  // docs/deployment-runbook.md) — it is a no-op, and harmless, over plain
  // HTTP in local dev. Not forcing it off in dev because Next.js only sends
  // response headers it's told to; the browser itself ignores HSTS on a
  // non-HTTPS response.
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

const nextConfig = {
  reactStrictMode: true,
  // `clamscan` (lib/malware-scan.ts, FR-3.11) spawns clamd/clamdscan
  // connections and isn't designed to be run through a bundler; this keeps
  // it as a plain runtime require() instead of letting webpack process it.
  // (Note: this was NOT the fix for a real "Cannot read properties of
  // undefined (reading 'from')" bug hit while building this out — that was
  // a dynamic `await import('stream')` resolving Readable to undefined in
  // this same file, fixed by a static `import { Readable } from 'stream'`
  // instead. This external-packages entry is kept as separate, genuine
  // defensive hardening for a package with native/process-spawning behavior.)
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
    },
    // This Next.js version (14.2.x) names the option
    // experimental.serverComponentsExternalPackages; it moved to a stable
    // top-level serverExternalPackages in Next 15 — update this key if/when
    // this project upgrades past Next 14.
    serverComponentsExternalPackages: ['clamscan'],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: SECURITY_HEADERS,
      },
    ];
  },
};

export default nextConfig;
