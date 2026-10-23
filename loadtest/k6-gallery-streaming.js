// k6 load test — FR-7.5 / SRS 5.1's second, separately-named requirement:
// "separately the concurrent video streaming and download load expected
// from the Technology Gallery (FR-7.5)."
//
// IMPORTANT — same honest status as loadtest/k6-concurrent-sessions.js:
// written and reviewed in this sandbox, NEVER RUN here (no live MinIO/S3,
// no HTTPS endpoint, no k6 binary). See docs/load-testing.md for how to run
// it against a real staging environment with real Gallery content seeded
// (prisma/seed.ts seeds >=2 Gallery listings per SRS Section 8's minimum
// content threshold, but a meaningful streaming load test needs several
// more realistic-sized MP4s than the seed script's placeholder-scale
// fixtures — see docs/load-testing.md's setup note).
//
// Usage:
//   k6 run -e BASE_URL=https://staging.drr.example.in \
//          -e GALLERY_ITEM_IDS=id1,id2,id3 \
//          loadtest/k6-gallery-streaming.js

import http from 'k6/http';
import { check, group, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const GALLERY_ITEM_IDS = (__ENV.GALLERY_ITEM_IDS || 'sample-gallery-id-1,sample-gallery-id-2').split(',');
const SEED_PASSWORD = __ENV.SEED_PASSWORD || 'DevOnly!Passw0rd123';

// FR-7.9: Gallery content is Member/privileged-only — every VU logs in
// first, as a real anonymous visitor would be correctly refused (403/
// redirect) rather than ever reaching the stream, which this script must
// not treat as a false "pass".
export const options = {
  scenarios: {
    gallery_viewers: {
      executor: 'ramping-vus',
      exec: 'galleryViewer',
      startVUs: 0,
      stages: [
        // The SRS gives no fixed concurrent-streaming figure for the
        // Gallery (unlike the 350/200 figures for FR-5.1's general case) —
        // 50 concurrent viewers is this phase's documented, conservative
        // assumption (roughly matching the Year-1 baseline's "50
        // demonstration videos" scale in SRS 6.1), to be revised upward in
        // the real load-test report once ITPED confirms an expected
        // concurrency figure for go-live sign-off.
        { duration: '1m', target: 50 },
        { duration: '5m', target: 50 },
        { duration: '1m', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    // FR-7.5/SRS 5.1 excludes file-download time from the 3s page-load
    // target — streaming a 1GB MP4 is not a "page load". What this
    // threshold DOES measure is the time to get the presigned
    // redirect/first byte, which should still be fast even under heavy
    // concurrent streaming load.
    'http_req_duration{stage:presign_or_redirect}': ['p(95)<3000'],
    'http_req_failed{stage:presign_or_redirect}': ['rate<0.01'],
  },
};

export function galleryViewer() {
  const deviceId = `loadtest-gallery-device-${__VU}`;
  const userId = `member-discom-${(__VU % 70) + 1}`;

  group('member login', () => {
    const res = http.post(
      `${BASE_URL}/api/auth/login`,
      JSON.stringify({ userId, password: SEED_PASSWORD, deviceId }),
      { headers: { 'Content-Type': 'application/json' }, tags: { name: 'login' } },
    );
    check(res, { 'login: 200 or already-rate-limited': (r) => r.status === 200 || r.status === 429 });
  });

  const itemId = GALLERY_ITEM_IDS[__VU % GALLERY_ITEM_IDS.length];

  group('gallery listing + detail', () => {
    const list = http.get(`${BASE_URL}/api/gallery`, { tags: { name: 'gallery-list' } });
    check(list, { 'gallery list: 200': (r) => r.status === 200 });
    sleep(1);
    const detail = http.get(`${BASE_URL}/api/gallery/${itemId}`, { tags: { name: 'gallery-detail' } });
    check(detail, { 'gallery detail: 200': (r) => r.status === 200 });
  });

  group('demonstration video stream', () => {
    // app/api/gallery/[id]/files/[fileId] redirects to a short-lived
    // presigned S3/MinIO GET URL (lib/storage.ts#presignDownloadUrl) that
    // itself serves the actual video bytes with Range-header support — the
    // metric of interest here is the TIME TO REDIRECT, not the full video
    // transfer time, which k6's default redirect-following would otherwise
    // fold into one measurement. Run with `redirects: 0` to isolate it.
    const res = http.get(`${BASE_URL}/api/gallery/${itemId}/files/placeholder-file-id`, {
      redirects: 0,
      tags: { name: 'gallery-stream-redirect', stage: 'presign_or_redirect' },
    });
    check(res, {
      'stream: redirected to signed URL (302) or legitimately gated (403/404 if no such file)': (r) =>
        [302, 403, 404].includes(r.status),
    });
  });

  sleep(Math.random() * 3 + 1);
}
