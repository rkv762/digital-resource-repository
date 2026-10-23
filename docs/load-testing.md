# Load testing — SRS 5.1 (Performance)

SRS 5.1 requires, verbatim:

> Before go-live, the Developer shall conduct a load test simulating at
> least 350 concurrent Member sessions plus a margin for growth, and
> separately the concurrent video streaming and download load expected from
> the Technology Gallery (FR-7.5). The Developer shall report actual
> response times and any breaking point identified, and shall submit the
> load-test report to ITPED for sign-off.

## Honest status: not executed in this sandbox

`loadtest/k6-concurrent-sessions.js` and `loadtest/k6-gallery-streaming.js`
are real, runnable k6 scripts, correctly modelling the SRS's named scenario
(350 concurrent Member sessions = 70 Discoms x 5 devices, plus Admin/
Reviewer/Approver sessions, plus >=200 concurrent anonymous visitors; and a
separate Gallery streaming/download scenario for FR-7.5). **Neither script
has been run in this sandbox.** There is no live Postgres/Redis/MinIO/
ClamAV stack here, no HTTPS endpoint to target, and no k6 binary installed.
Running them, capturing the real p95 numbers, finding the actual breaking
point, and submitting the signed-off report to ITPED is a **required
pre-go-live activity against a real staging or production-shaped
environment** — it cannot be faked or approximated from this sandbox, and
this document does not claim otherwise.

## How to run these scripts for real, before go-live

### 1. Prerequisites

- A staging (or production) deployment reachable over HTTPS, built per
  `docs/deployment-runbook.md`, with `docker-compose.prod.yml`'s services
  (or your real hosting equivalents) actually running — live Postgres,
  Redis, MinIO/S3, ClamAV.
- The database seeded via `npm run prisma:seed` (`prisma/seed.ts`) — this
  creates the 70 fixture Member accounts (`member-discom-1` ...
  `member-discom-70`) the concurrent-session script logs in as, with the
  **DEV-ONLY** password documented in that file's own header comment (never
  reuse that password anywhere near a real production account).
- For the Gallery streaming script specifically: seed several Gallery
  listings with **realistic-sized** demonstration videos (the seed script's
  own fixtures are placeholder-scale, per SRS Section 8's minimum content
  threshold of >=2 listings — a meaningful streaming load test should use
  closer to the SRS 6.1 baseline's "4-6 minute, 1080p" video size, which you
  will need to upload to the staging environment separately before running
  this script).
- [k6](https://k6.io/docs/get-started/installation/) installed on the
  machine (or CI runner) that will generate the load — NOT inside the
  application container itself, so the load generator's own resource usage
  never skews the numbers you are trying to measure.

### 2. Run the concurrent-sessions scenario

```bash
k6 run \
  -e BASE_URL=https://staging.drr.example.in \
  -e SEED_PASSWORD='<the seed script's documented dev-only password>' \
  loadtest/k6-concurrent-sessions.js
```

This ramps to 350 simulated Member sessions (spread across 70 Discoms x 5
devices, matching FR-2.3's own concurrent-device model) plus 10 simulated
privileged sessions plus 200 simulated anonymous visitors, sustains that
load for 5 minutes, then ramps down. k6's own summary output reports p95
response time per named request group; the script's `thresholds` block
already encodes the SRS 5.1 pass/fail bar (p95 < 3000ms, < 1% failure rate)
so a CI run can fail outright on regression.

### 3. Run the Gallery streaming scenario

```bash
k6 run \
  -e BASE_URL=https://staging.drr.example.in \
  -e GALLERY_ITEM_IDS=<comma-separated real TechnologyListing ids> \
  -e SEED_PASSWORD='<same dev-only seed password>' \
  loadtest/k6-gallery-streaming.js
```

This measures the presign/redirect latency to the signed video URL under
concurrent load (not full video transfer time, which FR-7.5/SRS 5.1
explicitly excludes from the 3-second target — "excluding network and
file-download time").

### 4. Find the actual breaking point

SRS 5.1 also asks for "any breaking point identified." Re-run
`k6-concurrent-sessions.js` with the `stages` ramp target raised in steps
(e.g. 500, 750, 1000 concurrent Member VUs) until either the p95 threshold
fails or the server starts returning 5xx errors, and record at which
concurrency that happens. This is a manual, iterative exercise against the
real staging environment — not something either script automates by itself,
since the SRS asks for the actual number found, not a hypothesis.

### 5. Report and sign-off

Per SRS 5.1, the actual response times measured and the breaking point
found must be written up and submitted to ITPED for sign-off before
go-live. This document is the "how to produce that report" guide, not the
report itself — the report can only exist once the scripts above have
actually been run against a real environment.

## Why these specific concurrency numbers

- **350 Member sessions** = 70 Discoms x 5 devices — SRS 5.1's own figure,
  directly derived from FR-2.2 (up to 70 Discoms) x FR-2.3 (up to 5
  concurrent devices per Member login).
- **200 anonymous visitors** — SRS 5.1's own stated minimum.
- **10 privileged (Admin/Reviewer/Approver) sessions** — the SRS does not
  give a fixed figure for this login type. 10 is this phase's documented,
  conservative assumption for a single ITPED/AIDA governance team; revise
  upward if ITPED confirms a larger review team at go-live.
- **50 concurrent Gallery viewers** — likewise not fixed by the SRS; chosen
  to roughly track the Year-1 baseline's "50 demonstration videos" scale
  from SRS 6.1 as a starting assumption, not a measured requirement. Treat
  both of these as starting points to be revised once ITPED states an
  actual expected concurrency for sign-off, not as SRS-mandated minimums
  the way the 350/200 figures are.
