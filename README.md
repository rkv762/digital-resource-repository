# Digital Resource Repository for DISCOMs

A web-based portal for the Indian electricity distribution sector, built for
ITPED/AIDA under the SRS "Digital Resource Repository for DISCOMs." It
serves Public-tier content to any visitor without login, and personalises
access across a Member/Admin/Reviewer/Approver governance workflow for
registered Discoms and ITPED/AIDA staff.

See `docs/implementation-status.md`'s **Go-Live Readiness** section for an
honest, SRS-Section-8-referenced summary of exactly where this build stands
— implemented and unit-tested, implemented but needing live-environment
verification, explicitly out of scope, or requiring an external pre-go-live
activity (security pen test, accessibility audit, load test, restore
rehearsal).

## Architecture summary

- **App**: Next.js 14 (App Router), TypeScript (strict), Tailwind CSS.
- **Database**: PostgreSQL via Prisma (`prisma/schema.prisma` is the
  authoritative data model).
- **Object storage**: any S3-compatible store (SeaweedFS locally; a real
  managed S3-compatible bucket in production — see `docker-compose.prod.yml`'s
  comment on why self-hosted MinIO is no longer recommended).
- **Job queue**: BullMQ over Redis, run by a separate long-running worker
  process (`worker/index.ts`) — weekly broken-link checks, the daily
  notification digest, expert-PII deletion on consent withdrawal, and a
  weekly audit-retention report.
- **Malware scanning**: ClamAV, invoked on every file upload.
- **Testing**: Vitest for pure-logic unit tests (189 passing, no live DB
  required); Playwright is wired for e2e but needs a live stack to run
  meaningfully.

Nothing here depends on a named proprietary portal product (SRS 2.5) — see
`docs/data-portability-and-escrow.md` for the full rationale and the
concrete data-export commands that back it up.

## Local development setup

### Option 1: GitHub Codespaces (no local install required)

If you can't install Git/Docker/Node locally (e.g. a locked-down company
laptop with no admin rights), use a Codespace instead — it runs entirely on
GitHub's infrastructure; only the "GitHub Codespaces" VS Code extension is
needed locally, which installs per-user with no admin rights.

1. Install the **GitHub Codespaces** extension in VS Code (Extensions view,
   no admin needed) and sign in with the GitHub account that has access to
   this repository.
2. Command Palette (`Ctrl+Shift+P`) → **"Codespaces: Create New Codespace"**
   → select this repository → branch `main` → any machine size (2-core is
   enough).
3. The devcontainer (`.devcontainer/devcontainer.json`) automatically runs
   `docker compose up -d` (which also creates the S3 bucket + CORS policy via
   the `s3-init` service), installs npm dependencies, generates the Prisma
   client, and applies migrations — watch the "Creating container" log for
   progress.
4. Once it finishes, run `npm run prisma:seed` then `npm run dev` in the
   Codespace's terminal (same commands as below) — VS Code will prompt to
   open a browser preview on port 3000 automatically.
5. Stop the Codespace when done (or let it auto-suspend) to avoid burning
   your free monthly Codespaces hours.

### Option 2: Local machine with Docker

```bash
# 1. Bring up Postgres, Redis, S3 (SeaweedFS; auto-creates the drr-content
#    bucket), ClamAV and MailHog
docker compose up -d

# 2. Install dependencies
npm install
cp .env.example .env   # fill in real values — see .env.example's own comments

# 3. Apply the schema
npx prisma migrate deploy   # or: npm run prisma:migrate (interactive, for schema changes)

# 4. Optional: seed demo/UAT data (DEV-ONLY credentials — see prisma/seed.ts's
#    own header warning; never run this against a production database)
npm run prisma:seed

# 5. Run the app
npm run dev

# 6. In a second terminal, run the background worker (digests, link-check,
#    PII deletion, audit retention)
npm run worker
```

The app is then at `http://localhost:3000`. If you ran the seed script, sign
in with `admin.itped` (or `reviewer.aida`, `approver.directorateships`,
`member.uppcl`) and the password printed by the seed script's own console
output (also documented in `prisma/seed.ts`'s header comment).

## Test and build commands

```bash
npm run test        # Vitest — pure-logic unit tests, no live DB needed
npm run typecheck    # tsc --noEmit
npm run build        # next build
npm run lint         # eslint
npm run test:e2e      # Playwright — needs a live stack (docker-compose up) to be meaningful
```

All four of the first three must stay clean before any commit is considered
done in this repository's own convention (see `docs/implementation-status.md`
for the running record of this across every phase).

## Production deployment

See `docs/deployment-runbook.md` for the full procedure (environment
variables, `prisma migrate deploy`, running the worker as a long-running
process via a container restart policy or a systemd unit, backup/restore,
monitoring, incident response, scaling). `docker-compose.prod.yml` and
`Dockerfile` are a portable, non-proprietary production-shaped baseline —
not a specific cloud vendor's template (SRS 2.4 names a MeitY-empanelled
Indian cloud provider or a Tier III data centre as the intended target, not
a particular provider's own tooling).

## Documentation index (`docs/`)

- **`docs/implementation-status.md`** — the running, honest record of what's
  real vs. stubbed across every phase, and the **Go-Live Readiness**
  summary cross-referencing SRS Section 8's acceptance criteria one by one.
- **`docs/security-review-checklist.md`** — OWASP ASVS Level 2-mapped
  checklist: implemented / needs live verification / requires an external
  penetration test before go-live.
- **`docs/accessibility-audit.md`** — WCAG 2.1 AA code-level review: what
  was checked and fixed, and what still needs a real screen-reader/keyboard
  walkthrough before go-live.
- **`docs/load-testing.md`** + `loadtest/k6-concurrent-sessions.js` +
  `loadtest/k6-gallery-streaming.js` — the SRS 5.1 load-test scripts and
  how to actually run them against a real staging environment (not yet
  executed in this repository's own sandbox history).
- **`docs/deployment-runbook.md`** — deploy, backup/restore, RPO/RTO,
  monitoring, incident response, scaling, credential handover.
- **`docs/data-portability-and-escrow.md`** — why this stack has no
  proprietary-vendor lock-in, and what a source-code escrow handover
  package should contain.
- **`docs/admin-manual.md`** — taxonomy configuration, account management,
  SystemConfig-backed policies with no dedicated UI yet, the KPI dashboard.
- **`docs/user-guides.md`** — practical, how-to guides for Member, Admin,
  Reviewer and Approver users.

## Repository layout

```
app/            Next.js App Router pages and API routes
lib/            Pure-logic modules (validation, RBAC, workflow, etc.) — the
                unit-tested core of the application
components/     Shared React components
prisma/         Schema, migrations, and the demo/UAT seed script
worker/         Long-running background job process (BullMQ)
tests/          Vitest unit tests (189 passing)
loadtest/       k6 load-test scripts (SRS 5.1)
docs/           Every handover deliverable listed above
```
