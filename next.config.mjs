/** @type {import('next').NextConfig} */

// SRS 5.3 (Security, OWASP ASVS L2): baseline HTTP security headers applied
// to every response. See docs/security-review-checklist.md for the full
// ASVS mapping and what still needs a live pen test to verify.
//
// Content-Security-Policy is NOT set here — it moved to middleware.ts,
// because it needs a fresh per-request nonce (a nonce reused across
// requests defeats its own purpose, and next.config.mjs's headers() only
// runs once at build/config time, never per-request). Setting it here too
// would add a SECOND Content-Security-Policy response header; multiple CSP
// headers are enforced as an intersection, and the non-nonce'd policy here
// would block every nonce'd script the middleware one allows. See
// middleware.ts for the full nonce/strict-dynamic story, including the
// real production bug (all client-side interactivity silently broken) that
// motivated it.

const SECURITY_HEADERS = [
  // Legacy-browser fallback for frame-ancestors (set in middleware.ts's
  // CSP) — SAMEORIGIN, not DENY, for the SCORM/Office-preview
  // same-origin-iframe reason documented there.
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
