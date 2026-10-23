# Deployment & operations runbook (SRS 5.8)

SRS 5.8 requires, at go-live: "a deployment and operations runbook (backup,
restore, scaling, monitoring and incident response), with all system,
hosting and third-party account credentials transferred to ITPED." This is
that runbook.

## 1. Architecture summary

- **App**: Next.js 14 (App Router), TypeScript strict, Tailwind — a single
  Node.js process serving both pages and API routes.
- **Worker**: a separate long-running Node.js process (`worker/index.ts`)
  running BullMQ jobs against Redis: weekly broken-link check
  (`worker/jobs/link-check.ts`), daily digest email
  (`worker/jobs/digest.ts`), expert-PII-deletion on consent withdrawal
  (`worker/jobs/expert-pii-deletion.ts`), and a weekly audit-retention
  report (`worker/jobs/audit-retention.ts`).
- **Postgres** — the system of record (`prisma/schema.prisma`).
- **Redis** — BullMQ job queues only (no session/cache data lives here that
  isn't reconstructible).
- **S3-compatible object storage** (LocalStack locally, a real managed
  S3-compatible bucket in production) — uploaded files (`lib/storage.ts`).
- **ClamAV** — malware scanning of every upload (`lib/malware-scan.ts`).

See `docs/data-portability-and-escrow.md` for why this stack has no
proprietary-vendor dependency (SRS 2.5/5.6).

## 2. Environment variables

Every variable the app reads is listed, with a one-line purpose, in
`.env.example` at the repo root. Copy it to `.env` and fill in real values
before first deploy. The variables that MUST be changed from their
`.env.example` placeholder before any production use:

- `DATABASE_URL`, `REDIS_URL` — point at the real production Postgres/Redis.
- `S3_*` — point at the real production bucket (India region, per SRS 5.3's
  data-residency requirement).
- `CLAMAV_HOST`/`CLAMAV_PORT` — point at the real ClamAV daemon.
- `JWT_SECRET` — a real, random, >=32-character secret; never the
  placeholder value.
- `SMTP_*` — a real outbound mail relay (not MailHog, which is dev-only).
- `CAPTCHA_SECRET_KEY`/`CAPTCHA_SITE_KEY` — real hCaptcha/Turnstile
  credentials. **This is a hard go-live blocker**: `lib/captcha.ts` treats
  an unset `CAPTCHA_SECRET_KEY` as "always pass" (a documented dev no-op) —
  leaving this unset in production silently disables FR-1.2/5.3's CAPTCHA
  protection on registration, password reset and anonymous-download-limit
  enforcement.
- `APP_BASE_URL` — the real public HTTPS origin (used to build links in
  outbound emails).

## 3. Deploying

### First deploy

```bash
npm install
npx prisma migrate deploy      # applies every migration in prisma/migrations/ in order
npm run prisma:seed            # OPTIONAL, demo/UAT only — see prisma/seed.ts's own
                                # DEV-ONLY credential warning; never run against a
                                # real production database with real Discom data
npm run build
npm run start                  # or: docker compose -f docker-compose.prod.yml up -d
npm run worker                 # as its own long-running process — see section 5
```

Before first use, configure CORS on the production S3-compatible bucket (one-time,
on the provider's side — AWS S3, DigitalOcean Spaces, etc. all expose this as a
bucket setting or `PutBucketCors` API call). File uploads (FR-3.5/FR-3.12) and
in-browser Gallery video streaming (FR-6.6/FR-7.5) both PUT/GET directly from the
browser to a presigned URL on the bucket's own origin, not through this app's
server — without CORS allowing the app's real domain, every upload fails exactly
the way it does locally without `.devcontainer/localstack-init`'s bucket CORS
config (see that script for the local-dev equivalent). Scope `AllowedOrigins` to
the app's actual production domain here, not `*`.

### Subsequent deploys

```bash
git pull
npm install
npx prisma migrate deploy      # idempotent — only applies new migrations
npm run build
# restart the app and worker processes (see section 5 for how, depending
# on your process manager)
```

Always run `npx prisma migrate deploy` (never `prisma migrate dev`) against
a production database — `migrate dev` can prompt for destructive resets in
a way `migrate deploy` never does.

## 4. Running `worker/index.ts` as a long-running process

The worker is a plain Node.js process with no built-in supervisor — it must
be kept running and restarted on crash by whatever process manager the
hosting environment provides. Two portable options (deliberately not tied
to one PaaS, per SRS 5.2's portability requirement):

### Option A — container restart policy (if deployed via
`docker-compose.prod.yml` or equivalent)

The `worker` service in `docker-compose.prod.yml` already sets
`restart: always` — Docker itself restarts the process on crash or host
reboot. No further configuration needed beyond `docker compose up -d`.

### Option B — systemd unit (if deployed directly on a VM, no containers)

```ini
# /etc/systemd/system/drr-worker.service
[Unit]
Description=Digital Resource Repository — background worker
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/drr
EnvironmentFile=/opt/drr/.env
ExecStart=/usr/bin/npm run worker
Restart=always
RestartSec=5
User=drr

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now drr-worker
sudo systemctl status drr-worker     # check it's running
journalctl -u drr-worker -f          # follow its logs
```

The same pattern (a `drr-app.service` unit running `npm run start`) works
for the app process itself if not containerised.

## 5. Monitoring

- **Availability target**: SRS 5.4 requires >=99.5% monthly availability
  (excluding planned maintenance notified 48h in advance). Point an
  uptime/synthetic monitor (e.g. a simple HTTP check against `/` every
  minute from outside the hosting network) at the production URL and alert
  on failure. This is an operational tool choice (UptimeRobot, a cloud
  provider's own health-check service, Prometheus blackbox-exporter, etc.)
  — no specific product is prescribed here, consistent with SRS 2.5's
  no-proprietary-dependency constraint.
- **Application logs**: both the app and worker processes log to stdout/
  stderr (`console.error`/`console.log` throughout this codebase) — route
  these through your process manager/container runtime's log collection
  (systemd's `journalctl`, or Docker's log driver) to a retained log store.
- **Database**: monitor Postgres connection count, disk usage (for the
  storage-growth projections this app's `lib/kpi/aggregate.ts` already
  tracks against the SRS 6.1 baseline — see the KPI dashboard,
  `app/admin/kpi-dashboard`), and replication lag if a standby is added
  later.
- **Audit log as an operational signal**: `AuditEvent` rows with
  `result: 'FAILURE'` for `login.failed` at unusual volume are an early
  brute-force/incident indicator — alongside the rate-limit buckets this
  phase added (`AuthRateLimitLog`), a simple periodic query counting
  recent failures is a reasonable first monitoring rule.

## 6. Backup procedure (SRS 5.4)

SRS 5.4: "Backups shall run daily and be retained for 30 days, with a
Recovery Point Objective of 24 hours and a Recovery Time Objective of 8
hours." SRS 5.3: "All data, including backups, shall be stored in India."

### What to back up

1. **Postgres** — the full database (`pg_dump` or the managed-Postgres
   provider's own automated snapshot feature, whichever the hosting
   provider offers). This is the system of record for every table in
   `prisma/schema.prisma`.
2. **Object storage (S3-compatible bucket)** — every uploaded `ContentFile`/
   Gallery file. Most managed S3-compatible providers offer built-in
   cross-region or versioned backup (prefer that — see
   `docker-compose.prod.yml`'s note on why production shouldn't self-host
   MinIO); otherwise a scheduled `aws s3 sync` to a second bucket/location
   is the equivalent.

Redis is NOT backed up — it holds only transient BullMQ job state; losing it
only means a queued job (e.g. a not-yet-sent digest email) needs to be
re-triggered, not data loss of record.

### Suggested daily schedule

```bash
# Postgres — run once daily, e.g. via cron at 02:00 IST (low-traffic window)
pg_dump "$DATABASE_URL" | gzip > /backups/postgres/drr-$(date +%F).sql.gz

# Object storage — sync to a second India-region bucket/location daily
aws s3 sync "s3://${S3_BUCKET}" "s3://${S3_BACKUP_BUCKET}" --endpoint-url "${S3_ENDPOINT:-}" --delete
```

Retain both for 30 days (a simple `find /backups -mtime +30 -delete` cron
line, or the managed provider's own lifecycle-policy equivalent for object
storage), per SRS 5.4's explicit 30-day retention figure. **Both the primary
data and its backups must stay in an India region/data centre** per SRS
5.3 — do not point the backup target at a non-India location.

## 7. Restore procedure

```bash
# Postgres restore (to a freshly provisioned instance, or in place after
# confirming the primary is unrecoverable)
gunzip -c /backups/postgres/drr-<date>.sql.gz | psql "$DATABASE_URL"

# Object storage restore
aws s3 sync "s3://${S3_BACKUP_BUCKET}" "s3://${S3_BUCKET}" --endpoint-url "${S3_ENDPOINT:-}" --delete

# Then redeploy the app pointing DATABASE_URL/S3_* at the restored targets
npx prisma migrate deploy   # confirm schema matches the restored data's migration history
npm run build && npm run start
```

### RPO/RTO and the restore rehearsal

- **RPO 24 hours**: met by the daily backup schedule above — at most one
  day of data is at risk between backups.
- **RTO 8 hours**: the restore steps above are mechanically straightforward
  and should complete in well under 8 hours on a reasonably sized Year-1
  dataset (SRS 6.1: ~15-18GB raw), but **this has not been rehearsed
  end-to-end in this sandbox** (there is no live Postgres/S3 here to
  restore into). SRS 5.4 is explicit that these targets "shall be
  demonstrated through a restore rehearsal before go-live" — this is a
  **required pre-go-live exercise against a real staging environment**:
  actually take a backup, actually destroy/replace the staging database and
  bucket, actually restore from the backup, and time it. Record the actual
  time taken and any gaps found, and only then consider RPO/RTO
  demonstrated. This runbook gives the correct procedure; it does not
  substitute for having actually run it once.

## 8. Incident response

1. **Detect** — via the monitoring in section 5 (uptime check failure, log
   error-rate spike, or a user report).
2. **Triage** — check application logs first (`journalctl -u drr-app -f` or
   the container runtime's log tail), then Postgres/Redis/MinIO/ClamAV
   health (each has a `healthcheck`/liveness-check option in
   `docker-compose.prod.yml` or the equivalent managed-service dashboard).
3. **Contain** — if a security incident (unexpected `AuditEvent` pattern,
   suspected credential compromise), rotate `JWT_SECRET` immediately (this
   invalidates every existing session token, forcing re-login) and rotate
   any exposed credential (`S3_SECRET_ACCESS_KEY`, SMTP credentials,
   `CAPTCHA_SECRET_KEY`).
4. **Report** — SRS 5.3: "The Developer shall support ITPED in meeting
   applicable Indian cyber-security directions (for example, CERT-In
   incident reporting and log retention)." CERT-In's current guidelines
   require certain categories of incident to be reported within 6 hours of
   detection — this is an ITPED/hosting-provider operational commitment
   that this runbook names explicitly so it is not missed; this codebase
   itself does not automate CERT-In reporting (no such integration is in
   scope).
5. **Recover** — follow section 7 if a restore is required.
6. **Post-incident** — record the incident and resolution in whatever
   ticketing/incident log ITPED maintains operationally; this repository
   does not include an incident-tracking system of its own.

## 9. Scaling

- **Vertical**: raise the resource limits in `docker-compose.prod.yml` (or
  the managed-service equivalent) for `app`/`postgres` as load grows —
  SRS 5.2 explicitly expects the initial hosting to expand without a
  platform rebuild.
- **Horizontal (app only)**: the `app` service is stateless (sessions are
  JWT cookies verified against Postgres, not in-memory) — multiple `app`
  replicas behind a load balancer work with zero code change. The `worker`
  service should stay at a single replica per queue unless the BullMQ job
  definitions are reviewed for idempotency under concurrent workers (not
  verified in this phase — flagged for whoever scales it beyond one
  worker).
- **Storage**: SRS 6.1's Year-1 baseline (~15-18GB raw) and growth
  projections are tracked live against actual usage on the KPI dashboard
  (`app/admin/kpi-dashboard`); provision additional object-storage capacity
  in 100GB increments as that dashboard's storage-utilisation trend
  approaches the current allocation, per SRS 6.1's own guidance.

## 10. Credential handover (SRS 5.8)

At go-live, every credential referenced in `.env` (DB, Redis, S3, ClamAV,
JWT secret, SMTP, CAPTCHA) and every third-party account (the hosting
provider's own console login, the CAPTCHA provider's dashboard, the SMTP
relay's account) must be transferred to ITPED's own credential custody —
not left solely in the Developer's possession. This runbook does not and
cannot perform that transfer itself; it is an organisational handover step
for the Developer and ITPED to execute together at go-live, tracked here so
it is on the handover checklist rather than assumed.
