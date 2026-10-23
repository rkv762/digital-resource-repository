# Implementation status

Running, honest record of what's real vs. stubbed. Updated per phase; read
`prisma/schema.prisma` and `/tmp/claude-0/srs_full.md` (or wherever the SRS
lives in your checkout) as the sources of truth — this file just tracks
build state against FR ids.

## Go-Live Readiness (SRS Section 8 acceptance criteria)

This section is the single place a project owner can read to see, at a
glance, exactly where this build stands against the SRS it was built from.
Every bullet in SRS Section 8 ("Acceptance Criteria & Testing Requirements")
is addressed below, marked as exactly one of:

- **Implemented & unit-tested** — real code exists, and automated tests
  (189 passing Vitest tests as of this phase) verify the logic without
  needing a live environment.
- **Implemented, needs live-environment verification** — real code exists
  and has been verified with `tsc --noEmit`/`next build`, but can only be
  proven correct end-to-end against a live Postgres/Redis/MinIO/ClamAV
  stack and a real HTTP server, neither of which has ever existed in this
  sandbox across any phase.
- **Explicitly out of scope per SRS Section 7** — the SRS itself defers this.
- **Requires external activity before go-live** — a pen test, accessibility
  audit, load test or restore rehearsal that by its nature needs a live
  environment, real assistive technology, or an independent third party,
  and cannot be performed inside this sandbox at all.

| # | SRS Section 8 criterion | Status | Evidence / reference |
| - | --- | --- | --- |
| 1 | Registration (FR-1) and RBAC for all four login types function correctly, tested end to end | Implemented, needs live-environment verification | `tests/password-policy.test.ts`, `tests/lockout.test.ts`, `tests/session-policy.test.ts`, `tests/rbac.test.ts` cover the pure logic; `app/api/auth/*` routes are real Prisma code never run against a live Postgres here |
| 2 | Search returns correct results against representative test queries/personas | Implemented, needs live-environment verification | `tests/search-query.test.ts`, `tests/search-synonyms.test.ts` cover the query-building/synonym logic; the actual `ts_rank`/tsvector query (`app/api/search/route.ts`) has never run against a live Postgres with the FR-5.3 trigger migration applied |
| 3 | Admin->Reviewer->Approver workflow with complete audit trail, tested for all 3 content types + a review-date change requiring countersignature | Implemented & unit-tested (logic) / needs live-environment verification (routes) | `tests/workflow.test.ts`, `tests/generic-workflow-service.test.ts` (the shared engine reused by ContentItem/TechnologyListing/ExpertProfile/DiscomWorkListing — FR-7.3/8.4/8.10), `tests/review-schedule.test.ts` (FR-4.7/10.1 countersignature gate) |
| 4 | Access Tier/jurisdiction never rendered in any end-user/public view; Functional Group visible to logged-in Members, never to public, across all 3 content types | Implemented & unit-tested | `tests/visibility.test.ts`, `tests/get-public-view.test.ts` (14-case matrix) for `ContentItem`; `lib/expert-consent.ts`/`lib/member-only-gate.ts` + `tests/expert-consent.test.ts`/`tests/member-only-gate.test.ts` for Experts/Gallery/Go-To-Discom-Partner, which are member-only in their entirety (stricter than the ContentItem rule, by design — FR-7.9/8.5/8.8) |
| 5 | Security review completed; backup/DR process tested | Requires external activity before go-live | `docs/security-review-checklist.md` (self-assessment + ASVS L2 mapping, explicitly not a substitute for the real pen test); `docs/deployment-runbook.md` section 7 (restore procedure written, but the restore rehearsal itself has not been run — no live Postgres/S3 exists in this sandbox to rehearse against) |
| 6 | Load test demonstrates the 350-concurrent-session requirement + Gallery video load, signed off by ITPED | Requires external activity before go-live | `loadtest/k6-concurrent-sessions.js`, `loadtest/k6-gallery-streaming.js`, `docs/load-testing.md` — scripts written and reviewed this phase, **never executed** (no live stack, no k6 binary, no HTTPS endpoint in this sandbox) |
| 7 | Minimum content threshold met at launch (>=60 items across 12 subcategories, >=5 experts, >=2 Gallery listings, >=2 Go-To Discom Partner listings) | Implemented, needs live-environment verification | `prisma/seed.ts` seeds exactly these minimums (5/subcategory x 12 = 60 ContentItems, 5 Expert profiles, 2 Gallery listings, 2 Go-To Discom Partner work listings); validated with `tsc --noEmit` and dry-reviewed field-by-field, but **never run against a live Postgres** |
| 8 | Module-level and central search, External Link items, in-browser viewing work for every content type/access tier | Implemented, needs live-environment verification | `app/api/search/route.ts` (central+module search, one code path per Phase 3's own design note), `ContentItem.isExternalLink`/`externalUrl` (FR-3.8), `components/MediaPlayer.tsx`/`components/ScormPlayer.tsx` (FR-6.6) — all real code, not exercised against a live stack |
| 9 | Malware scanning, MFA, password/session policy demonstrated; all critical/high OWASP ASVS L2 findings closed | Implemented & unit-tested (policy logic) / Requires external activity before go-live (the ASVS sweep itself) | `lib/malware-scan.ts` (confirmed this phase to be invoked on every upload path including Gallery's, `app/api/gallery/[id]/files/complete/route.ts`), `lib/mfa.ts`, `lib/password-policy.ts`/`lib/lockout.ts`/`lib/session-policy.ts` (all unit-tested); see `docs/security-review-checklist.md` for the full ASVS mapping and the explicit "requires external pen test" line |
| 10 | WCAG 2.1 AA audit passed; availability monitoring configured against 99.5% | Requires external activity before go-live | `docs/accessibility-audit.md` records a real code-level pass (skip link, form-control labelling, status-message roles, contrast fixes) over the named components/pages this phase, but a full AA audit needs real screen-reader/keyboard testing not performable here; `docs/deployment-runbook.md` section 5 specifies the monitoring approach but no monitor has actually been stood up (no live deployment exists) |
| 11 | All SRS 5.8 handover deliverables accepted by ITPED | Implemented, needs live-environment verification (i.e., needs ITPED's actual sign-off) | Every deliverable SRS 5.8 names now exists in this repository: source code + build/infra config (`Dockerfile`, `docker-compose.prod.yml`), `docs/deployment-runbook.md`, `docs/admin-manual.md`, `docs/user-guides.md`, `docs/data-portability-and-escrow.md` — "accepted by ITPED" is an organisational sign-off step this sandbox cannot itself perform |
| 12 | Public view verified without login: Public items full+downloadable; Restricted items teaser-or-hidden correctly; no Restricted file/preview/download reachable by URL; Experts/Go-To-Discom-Partner/Gallery invisible and unreachable without login | Implemented & unit-tested | `tests/get-public-view.test.ts` (full tri-state matrix), `tests/fr13-search-exclusion.test.ts`, `tests/member-only-gate.test.ts`, `tests/download-auth.test.ts` — see `docs/implementation-status.md`'s own Phase 5 "Security-boundary verification" section below for the full trace of which code path each test covers |

### The representative UAT scenario list (SRS Section 8)

The SRS also lists ~20 representative UAT scenarios (registration with bad
CAPTCHA, five concurrent sessions with sixth-session handling, an infected
file quarantined at upload, a SCORM package launched, the anonymous
download limit triggering CAPTCHA, etc.). Every one of these maps to a
specific unit-tested `lib/` module already named in the table above and in
each phase's own section below (`lib/captcha.ts`, `lib/session-policy.ts`,
`lib/malware-scan.ts`, `components/ScormPlayer.tsx`,
`lib/anonymous-rate-limit.ts`, ...). None of them has been run as a literal
human UAT session against a live, deployed system in this sandbox — that
full UAT pass, with real humans clicking through the real UI against a real
database, is itself a required pre-go-live activity distinct from (and
broader than) any individual item in the table above.

### What this phase (security/accessibility/performance/handover hardening) added

- `lib/rate-limit.ts` — general IP+account-keyed rate limiting on
  `/api/auth/login`, `/api/auth/register`, `/api/auth/reset-password/request`
  (SRS 5.3), on top of the pre-existing FR-1.7 lockout and FR-13.7 anonymous
  download limiter.
- `next.config.mjs` security headers (CSP, X-Frame-Options,
  X-Content-Type-Options, Referrer-Policy, Permissions-Policy, HSTS).
- Confirmed (not found missing) that every `app/api/**/route.ts` validates
  its body with Zod, and that the Gallery file-upload routes added in
  Phase 4 already call `lib/malware-scan.ts`/`lib/file-validation.ts`
  identically to the original content-upload path — no bug found here, so
  none was "fixed"; this is recorded as a confirmed-clean spot-check, not a
  silent skip.
- A real accessibility pass fixing genuine WCAG failures (unassociated form
  labels on the Submit Content page, missing skip link, insufficient error-
  text contrast) — see `docs/accessibility-audit.md` for the full list.
- `docs/security-review-checklist.md`, `docs/accessibility-audit.md`,
  `docs/load-testing.md` + two k6 scripts, `docs/deployment-runbook.md`,
  `docs/data-portability-and-escrow.md`, `docs/admin-manual.md`,
  `docs/user-guides.md`, `README.md`, `Dockerfile`,
  `docker-compose.prod.yml`, `prisma/seed.ts` — every handover deliverable
  SRS 5.8 names, all written this phase.
- 189/189 tests passing (184 carried over + 5 new for `lib/rate-limit.ts`),
  `npx tsc --noEmit` clean, `npx next build` clean — verified at the end of
  this phase (see the final verification note below).

## Phase 1 — Scaffold + FR-1 (Registration & Auth) + FR-2 (Access Control & Login Types)

### Real and tested

- **Scaffold**: Next.js 14 App Router + TypeScript (strict) + Tailwind.
  `npm install`, `npm run dev` (boots, verified: `/`, `/register`, `/login`
  all return 200; `/admin/accounts` correctly 307-redirects to `/login` when
  unauthenticated), `npx prisma validate` / `prisma generate` all pass.
  `prisma migrate dev` was **not** run — no live Postgres in this sandbox;
  do that against a real `DATABASE_URL` before first deploy.
- **FR-1.1/1.2** — `app/(public)/register/page.tsx` +
  `app/api/auth/register/route.ts`: captures Discom official email, desired
  User ID, password (validated via `lib/password-policy.ts`), CAPTCHA token
  verified via `lib/captcha.ts`. Same CAPTCHA check wired into
  `app/api/auth/reset-password/request/route.ts` (FR-1.2's "same check...
  applies to password-reset requests").
- **FR-1.3** — registration creates a `User{isActive:false}` row; it sits in
  the Admin verification queue (`app/admin/registrations/page.tsx` +
  `app/api/admin/registrations/*`). Email domain is cross-checked against
  `RecognisedDiscom` (`lib/discom.ts`) before the request is even queued.
- **FR-1.4** — `app/api/admin/registrations/[id]/approve/route.ts` activates
  the login and calls `lib/mail.ts#sendRegistrationApprovedEmail`.
- **FR-1.5** — `app/api/auth/reset-password/{request,confirm}/route.ts`:
  single-use, sha256-hashed, 1-hour token in the new `PasswordResetToken`
  model (added additively to the schema — see below). No Admin step.
- **FR-1.6** — `app/admin/discoms/page.tsx` + `app/api/admin/discoms/*`:
  Admin CRUD on `RecognisedDiscom`. Both the register route and the approve
  route re-check "does this Discom already hold an active Member login"
  (`Organisation.user.isActive`).
- **FR-1.7** — `lib/password-policy.ts` (12 chars, letter+number+symbol,
  unit-tested), `lib/lockout.ts` (5 failed attempts -> 15 min lock,
  unit-tested), every failed attempt is written to `AuditEvent` via
  `lib/audit.ts` from `app/api/auth/login/route.ts`. Idle timeout:
  `lib/session-policy.ts#isSessionIdleExpired`, enforced in
  `lib/session.ts#resolveSession`, default 30 min via
  `SESSION_IDLE_TIMEOUT_MINUTES`.
- **FR-2.1** — exactly one sign-in endpoint (`/api/auth/login`) and the
  `LoginType` enum has exactly four values; there is no registration path
  for any other party.
- **FR-2.2** — `Organisation.user` is a 1:1 relation (`organisationId
  @unique` on `User`), so a Discom cannot hold two Member logins; FR-1.6
  rejection logic also enforces this at registration/approval time.
- **FR-2.3** — `lib/session-policy.ts` (unit-tested) + `lib/session.ts`:
  device-id cookie, up to 5 concurrent `Session` rows per Member, 6th
  attempt resolved per `SystemConfig['session.sixthDevicePolicy']`
  (`BLOCK` default, or `TERMINATE_OLDEST`). Admin UI to flip that
  `SystemConfig` key is **not** built yet — set it directly via
  `prisma.systemConfig.upsert` or a future admin settings page.
- **FR-2.4** — `lib/rbac.ts` (unit-tested): Admin and Reviewer share
  `content.edit`; only Approver holds `content.finalizeApproval` /
  `content.applyAidaEndorsed` / `content.countersignReviewDate`.
  `lib/attribution.ts` (unit-tested) is the chokepoint that stops
  Admin/Reviewer edits from changing `ContentItem.sourceOrganisationName`.
  Neither is wired into a content-edit endpoint yet because `ContentItem`
  CRUD is FR-4/FR-5 territory, out of this phase's scope — both are ready
  to import when that workflow is built.
- **FR-2.5** — enforced at the schema level already (`AccessTier` enum has
  exactly `PUBLIC`/`RESTRICTED`); enforcement at the content-serving layer
  ships with FR-3/FR-6.
- **FR-2.6** — `middleware.ts` + `lib/rbac.ts#ROUTE_ROLE_GUARDS` gate
  `/admin/internal/**` to Admin only; `app/admin/internal/page.tsx` is a
  stub page confirming the gate (verified: unauthenticated request
  redirects to `/login`). It is linked only from `app/admin/layout.tsx`'s
  nav, which itself only renders under `/admin` (Admin-gated) — never from
  any Member/Reviewer/Approver/public page.
- **FR-2.7** — `app/admin/accounts/page.tsx` +
  `app/api/admin/accounts/*`: Admin creates/deactivates
  Admin/Reviewer/Approver accounts, one nominated alternate per Reviewer
  (`User.isAlternateFor`, enforced unique in the API route). No shared
  credentials: each account is its own `User` row with its own password.
- **FR-2.8** — `lib/mfa.ts` (email OTP + TOTP via `otplib`), wired into
  `app/api/auth/login/route.ts` (issues the challenge for
  Admin/Reviewer/Approver or any Member with `mfaEnabled`) and
  `app/api/auth/mfa/verify/route.ts` (consumes it, then creates the
  session). New `MfaChallenge` model (added additively) holds the
  short-lived hashed email codes; `User.mfaSecret` is reserved for TOTP
  enrolment, which has no enrolment UI yet (stub: `lib/mfa.ts` functions
  exist and are usable, but there's no "scan this QR code" screen).
- **FR-2.9** — `lib/recusal.ts` (unit-tested): `resolveReviewerForItem`
  routes to the alternate when the candidate Reviewer's own Discom
  submitted the item, and `buildRecusalWorkflowEventData` produces a
  `WorkflowEvent{isRecusal:true}` payload. Not wired into an actual
  assignment endpoint yet — that's part of the FR-4 workflow, a later
  phase; this module is the ready-to-import building block the task asked
  for.

### Schema changes made in this phase (additive only)

- `PasswordResetToken` — needed for FR-1.5; wasn't in the original schema.
- `MfaChallenge` — needed for the email-OTP half of FR-2.8; wasn't in the
  original schema (`User.mfaSecret` only covers TOTP).

Nothing else in `prisma/schema.prisma` was touched.

### Explicitly stubbed / deferred (next engineer, please read)

- **CAPTCHA is a dev no-op** whenever `CAPTCHA_SECRET_KEY` is unset
  (`lib/captcha.ts`). This must never be true in a deployed environment —
  ops must configure a real hCaptcha/Turnstile secret before go-live. All
  the plumbing (same check on register + reset-password-request) is in
  place; only the provider credential is missing.
- **Mail is real SMTP, not real templates.** `lib/mail.ts` actually calls
  `nodemailer.sendMail`, but the bodies are plain text placeholders, not
  branded HTML. Delivery failures are swallowed (logged, not retried) —
  fine for this phase, but a production deployment should queue retries
  (the `worker/` BullMQ setup in `docker-compose.yml` is the obvious home
  for that, not built yet).
- **TOTP enrolment UI** doesn't exist; only the email-OTP MFA path has a
  working end-to-end UI (`/login` → inline one-time-code form).
- **`SystemConfig['session.sixthDevicePolicy']` has no admin settings page**
  to change it from the `BLOCK` default — set it via a direct DB write or
  a future admin settings screen.
- **No session-management UI** for a Member to see/revoke their own 5
  devices (FR-2.3 only requires the limit be enforced, which it is).
- **No `prisma/seed.ts`** yet, so there is no seeded Admin account to log in
  as locally — create the first Admin via a one-off `prisma.user.create`
  (there's a chicken-and-egg problem by design: Admin accounts are never
  self-registered, per FR-2.1/2.7).
- **Content workflow (FR-3/FR-4/FR-5/etc.) is entirely out of scope** for
  this phase. `lib/attribution.ts` and `lib/recusal.ts` are built and
  tested now because the task asked for them, but nothing calls them yet —
  that wiring is the first thing the FR-4 phase should do.
- **Home page, search, module navigation** are placeholders
  (`app/page.tsx`) — explicitly deferred to a later phase per the task
  brief.

### Tests

`npm run test` (Vitest, mocked logic only, no live DB): 40 tests across
`tests/rbac.test.ts`, `tests/attribution.test.ts`, `tests/recusal.test.ts`,
`tests/password-policy.test.ts`, `tests/lockout.test.ts`,
`tests/session-policy.test.ts`, `tests/discom.test.ts`. All passing.

API routes are not unit-tested in this phase (they need a live Postgres to
be meaningful); they were smoke-tested manually against `npm run dev`
(page routes returned 200, the Admin route redirected unauthenticated
requests to `/login` as expected) but not against a real database, since
none is running in this sandbox. Exercising them against the
`docker-compose.yml` Postgres/Redis/MinIO/MailHog stack is the natural next
step before this phase is considered deployment-ready.

## Phase 2 — FR-3 (Taxonomy & Metadata), FR-4 (Submission & Governance Workflow), FR-10 (Lifecycle & Scheduled Review)

### Real and tested (pure logic, 39 new Vitest tests, no live DB needed)

- **`lib/visibility.ts`** (FR-3.3) — single chokepoint for redacting
  `functionalGroup` (Member/privileged only, never anonymous) and the
  admin-only fields (`accessTier`, `jurisdictionOrDiscom`, owner/reviewer/
  approver assignment, next-review date/countersignature) from any
  `ContentItem` before it's serialised to a given viewer. Every route in
  this phase that returns a `ContentItem` calls `redactForViewer`; any
  later-phase view (public search, member-facing lists, FR-6/FR-13) must
  call it too rather than re-deciding field visibility ad hoc.
- **`lib/workflow.ts`** (FR-4.2/4.3/4.4/FR-10.3) — the full state-transition
  graph (`DRAFT -> SUBMITTED -> UNDER_REVIEW -> PENDING_APPROVAL ->
  APPROVED/PUBLISHED`, the `PENDING_APPROVAL <-> UNDER_REVIEW` return loop,
  `PUBLISHED -> UNDER_REVIEW` for FR-10.3 route-for-update, `PUBLISHED ->
  RETIRED`), each transition tagged with which `WorkflowActor` may perform
  it. `transition()` is the only sanctioned way an API route changes
  `ContentItem.state`; it throws `InvalidTransitionError` /
  `UnauthorizedTransitionError` rather than letting an illegal jump reach
  the database.
- **`lib/edit-classifier.ts`** (FR-4.9) — minor (title/summary/functional
  group/tags/external URL) vs. substantive (module, subcategory, access
  tier, file replacement) edit classification. Fails safe: an unrecognised
  field is always treated as substantive, so a later-added field can never
  silently bypass approval just because this classifier wasn't updated for
  it.
- **`lib/review-schedule.ts`** (FR-4.7, FR-10.1-10.4) — the countersignature
  gate (`proposeNextReviewDate` is Admin-only and always clears any prior
  countersignature; `countersignNextReviewDate` is Approver-only),
  `isDueForReview` (FR-10.2's predicate: published, countersigned date in
  the past), and `applyReassessmentOutcome` for FR-10.3's two outcomes.
- **`lib/file-validation.ts`** (FR-3.5, FR-3.8, FR-3.11, FR-3.12) —
  format/size limits per `FileFormatGroup` (25MB documents / 20MB images /
  1GB media, Admin-overridable), the SCORM-.zip-only-in-Training-Material-
  or-Tech-Gallery rule, the chunked-upload threshold (100MB), and an
  extension/mime-type consistency check (FR-3.11's "validate file type
  against extension before it reaches the Admin queue").

### Real, wired, but needs live infrastructure to verify end-to-end

- **FR-3.11 malware scanning** — `lib/malware-scan.ts` is a real `clamscan`
  integration against `CLAMAV_HOST`/`CLAMAV_PORT`, called from
  `app/api/content/upload/complete/route.ts` right after an upload
  finishes. SCORM `.zip` packages rely on ClamAV's own archive scanning
  (its `ScanArchive` directive) rather than this app unzipping them itself.
  On any scanner/connection failure it fails closed — `scanStatus` becomes
  `QUARANTINED`, never silently `CLEAN` — and logs loudly. **Not exercised
  against a live ClamAV daemon in this sandbox** (none is running here);
  `docker-compose.yml` already has a `clamav` service for this.
  `app/api/webhooks/scan-callback/route.ts` is the alternate async path for
  a scanner that reports back out-of-band, authenticated by a shared
  `SCAN_CALLBACK_SECRET` header rather than a user session (deliberately
  outside the `/api/content` role guard, since its caller isn't a logged-in
  user).
- **FR-3.12 resumable chunked upload** — `lib/storage.ts` is real
  `@aws-sdk/client-s3` code: presigned single-PUT for small files,
  presigned multipart (8MB parts, all part URLs returned up front for
  simplicity — a stricter resumable implementation would presign the next
  part lazily as each one completes, which is the natural follow-up) for
  files over the 100MB threshold, via `app/api/content/upload/presign` and
  `.../upload/complete`. **Not exercised against a live MinIO/S3 bucket in
  this sandbox**; `docker-compose.yml` already has a `minio` service.
  Over-limit files are rejected by `validateFile` before any presigned URL
  is even issued.
- **FR-3.8 weekly broken-link check** — `worker/jobs/link-check.ts` defines
  a real BullMQ queue + repeatable job (`0 3 * * 1`, every Monday) and
  `worker/index.ts` (new — `package.json` already referenced `npm run
  worker` but the file didn't exist yet) registers it and starts the
  worker process. It checks every `PUBLISHED` External Link item with a
  HEAD-then-GET fallback, flips `externalLinkBroken`, and notifies every
  Admin via an in-portal `Notification` row when links are found broken.
  **Not exercised against a live Redis in this sandbox.**

### FR-3.10 tradeoff: Functional Group stays a fixed enum

The task asked for Admin "to add/rename/retire ... Functional Group values
without redeploy." `FunctionalGroup` is a Prisma **enum** in the schema the
task said to extend only additively, and changing an enum's members needs a
migration regardless of any application code — there is no way to add a
genuinely new enum value without a redeploy. What *is* built, fully, without
a redeploy:

- **Subcategory** (a real table, not an enum) gets full CRUD: Admin can add,
  rename, and retire (soft-delete via `isActive`, preserving history on
  existing `ContentItem`s) subcategories per module —
  `app/admin/subcategories/page.tsx` + `app/api/admin/subcategories/**`.
- **Functional Group "offered values"** — a `SystemConfig` key
  (`content.offeredFunctionalGroups`) listing which of the six fixed enum
  values are currently offered on the submission form, settable by Admin
  via the same page / `app/api/admin/functional-groups`. This is the
  closest equivalent to "retire a Functional Group" the fixed-enum
  constraint allows without a schema migration.
- **File size limits** (`SystemConfig['content.fileLimits']`) are also
  Admin-configurable from the same page, per FR-3.5's explicit
  configurability requirement.

### FR-4 governance workflow — what's built

- `app/api/content/route.ts` (POST): Member creates a `DRAFT` with every
  FR-3.2/3.4/3.6/3.8/3.9 field (FR-4.1).
- `app/api/content/[id]/submit/route.ts`: Member submits (blocked without
  the FR-3.9 rights declaration); every submission lands in `SUBMITTED`,
  i.e. routes first to Admin regardless of source (FR-4.2).
- `app/api/content/[id]/admin-action` (`?action=forward|return`): Admin's
  full edit (attribution-guarded via the existing `lib/attribution.ts`)
  before forwarding to a Reviewer — `lib/content-workflow-service.ts#
  assignReviewer` applies the FR-2.9 recusal rule via the existing
  `lib/recusal.ts` and writes the recusal `WorkflowEvent` — or returning to
  the submitter (FR-4.2, FR-2.9).
- `app/api/content/[id]/reviewer-action`: Reviewer (or Admin, equivalent
  rights per FR-2.4) forwards to an Approver or returns with written
  suggestions; refuses to forward an item whose FR-3.9 declaration is
  missing (FR-4.3).
- `app/api/content/[id]/approver-action`: Approver confirms+publishes
  (optionally setting `aidaEndorsed`), rejects, or returns to Reviewer,
  closing the loop back to FR-4.3 (FR-4.4). Publish sets `publishedAt` and
  `datePosted` (once) without touching `sourceOrganisationName`,
  `yearOfOriginalPublication` or `downloadCount` — FR-4.5's standard
  attribution is whatever was captured at submission, carried through
  unchanged (FR-4.5).
- Every transition above goes through `lib/content-workflow-service.ts#
  applyTransition`, which always writes a timestamped `WorkflowEvent` with
  the acting user's id in the same DB transaction as the state change
  (FR-4.6). Minor/substantive edits outside a state transition are logged
  via the existing `recordAuditEvent` (FR-12.1's audit trail; FR-4.6 is
  specifically the `WorkflowEvent` trail).
- `app/api/content/[id]/review-date` (POST propose / PATCH countersign) and
  `app/api/content/[id]/reassess` implement FR-4.7/FR-10.1: Admin's
  proposed date is never in effect until the Approver's `PATCH`
  countersigns it.
- `app/api/content/[id]/edit` is the FR-4.9 entry point: `classifyEdit`
  decides whether the patch applies directly (audit-logged) or, for a
  substantive patch against a `PUBLISHED` item, is applied while the item
  is simultaneously transitioned back to `UNDER_REVIEW` — i.e. routed
  through the same FR-4.3/4.4 loop as a new submission, never slipped past
  it.
- `lib/notify.ts` + the existing `Notification` model: Admin/Reviewer/
  Approver actions call `notifyInPortal` on return/approve/reject (FR-4.8).
  Email is out of scope for this phase's notify calls (FR-4.8 only
  requires "minimum" in-portal); `lib/mail.ts` from Phase 1 is there if a
  later phase wants to add an email channel too.

One simplification worth flagging: Reviewer/Approver assignment picks "the
first active Reviewer/Approver account" rather than a real assignment
pool/round-robin, since the schema has no routing-pool concept and the SRS
doesn't specify one beyond the FR-2.9 recusal rule (which *is* fully
applied). A multi-Reviewer/Approver org would need a real assignment policy
added on top of `lib/content-workflow-service.ts`.

### FR-10 lifecycle — what's built

- `app/api/content/review-schedule` (GET) + `app/admin/review-schedule/
  page.tsx`: the FR-10.2 Due-for-Review view, built as the query-driven
  mechanism the task said to treat as primary (always correct, no scheduler
  dependency) — every `PUBLISHED` item with a `nextReviewDate`, flagged
  `due` via `lib/review-schedule.ts#isDueForReview`. No BullMQ job sits on
  top of this in this phase since the task said the query-driven view alone
  is acceptable.
- `app/api/content/[id]/reassess` + the same page: FR-10.3's two outcomes,
  "retain as current" (proposes a fresh date, uncountersigned until the
  Approver signs it — reuses the FR-4.7 mechanism exactly) and "route for
  update" (transitions `PUBLISHED -> UNDER_REVIEW` via `lib/workflow.ts`,
  re-entering FR-4).
- FR-10.4: `lib/review-schedule.ts#setRetiredFlag` only toggles
  `state: 'RETIRED'`/`retiredAt`; there is no dedicated UI button for it in
  this phase (it's reachable via the generic workflow machinery, e.g. a
  future admin action calling `applyTransition(..., to: 'RETIRED')`), since
  the SRS (Section 7) explicitly puts the archival *workflow* itself out of
  scope — only the flag needed to exist.

### UI pages built

`app/(member)/submit/page.tsx`, `app/admin/queue/page.tsx`,
`app/reviewer/queue/page.tsx`, `app/approver/queue/page.tsx`,
`app/admin/review-schedule/page.tsx`, `app/admin/subcategories/page.tsx`.
All are functional against the API routes above (fetch + plain React
state, consistent with Phase 1's pages), not static mockups. They have not
been visually polished or tested against a live Postgres — the honest
status is "wired correctly, smoke-testable once a DB is up," the same
caveat Phase 1 recorded for its own admin pages.

### Route guarding

Extended (not duplicated) the existing `lib/rbac.ts#ROUTE_ROLE_GUARDS` and
`middleware.ts` matcher with two new prefixes: `/submit` (MEMBER only,
FR-4.1) and `/api/content` (any authenticated login type — each route
handler narrows further by action/ownership, since a single prefix can't
express "Member owns this draft" or "this Reviewer is the one assigned").
`/api/content/upload/scan-callback` was deliberately placed outside
`/api/content` as `/api/webhooks/scan-callback`, since its caller is
scanning infrastructure authenticated by a shared secret, not a logged-in
user — putting it under the content guard would have made it
unreachable by its actual caller.

### Pre-existing bug fixed (not auth logic, a build-breaking omission)

`app/api/admin/registrations/route.ts`'s `GET` handler (Phase 1) had no
`export const dynamic = 'force-dynamic'`, so `next build` tried to
statically prerender it at build time with no `DATABASE_URL` available and
failed outright — this would have blocked every production build, not just
this phase's new routes. Fixed with the one-line Next.js convention; the
same line was added to every new GET route in this phase that reads
Prisma/request state (`/api/content`, `/api/content/queue`,
`/api/content/review-schedule`, `/api/admin/subcategories`,
`/api/admin/functional-groups`, `/api/admin/file-limits`). Verified
`npx next build` now completes with zero errors.

### Explicitly stubbed / deferred (next engineer, please read)

- **No live ClamAV/MinIO/Redis in this sandbox** — FR-3.11, FR-3.12 and
  FR-3.8's worker are real integration code, verified by `tsc --noEmit` and
  `next build`, but not exercised end-to-end. Bring up
  `docker-compose.yml` and smoke-test an actual upload → scan → publish
  round trip before calling this deployment-ready.
- **No seeded Member/Admin/Reviewer/Approver fixtures** for manually
  exercising the FR-4 workflow locally — same chicken-and-egg note as
  Phase 1's missing `prisma/seed.ts`.
- **Reviewer/Approver assignment is "first active account," not a real
  pool** (see above) — fine for a single-Reviewer/Approver deployment,
  needs a real policy for a multi-person ITPED team.
- **FR-9's full AIDA Endorsed UI/criteria workflow** is out of scope per
  the task brief — only the boolean fields on `ContentItem` are wired
  through the Approver's publish action.
- **FR-10.4's retirement UI button** doesn't exist yet (see above); the
  underlying flag and transition do.
- **FR-6/FR-13 public-facing rendering** (search, module pages, download
  gating by `AccessTier`) is out of scope for this phase; `lib/visibility.ts`
  and `canAccessRestrictedItem` are the ready-to-import building blocks for
  it, the same pattern as Phase 1 leaving `lib/attribution.ts`/
  `lib/recusal.ts` ready for this phase.

### Tests

`npm run test`: **79/79 passing** (the original 40 plus 39 new —
`tests/visibility.test.ts`, `tests/workflow.test.ts`,
`tests/edit-classifier.test.ts`, `tests/review-schedule.test.ts`,
`tests/file-validation.test.ts`). `npx tsc --noEmit` is clean. `npx next
build` completes with zero errors (previously failed on the pre-existing
bug above). API routes are not unit-tested for the same reason as Phase 1
(they need a live Postgres to be meaningful); the pure logic they all sit
on top of (`lib/workflow.ts`, `lib/edit-classifier.ts`,
`lib/review-schedule.ts`, `lib/visibility.ts`, `lib/file-validation.ts`) is
fully unit-tested instead, matching this phase's brief.

## Phase 3 — FR-5 (Search & Discovery), FR-6 (Content Display, Notification & Ordering)

### Schema changes made in this phase (additive only)

- `ContentItem.searchText String?` (FR-5.3) — plain text extracted from the
  born-digital file at upload time (`lib/text-extract.ts`, called from
  `app/api/content/upload/complete/route.ts` right after the FR-3.11 scan
  comes back `CLEAN`). Kept as its own column (not just folded straight into
  the tsvector) so it can be re-extracted or backfilled later without
  re-reading the source file from object storage.
- `ContentItem.searchVector Unsupported("tsvector")?` (FR-5.3/5.5) — kept
  current by a Postgres trigger (`content_item_search_vector_update`, in
  `prisma/migrations/20261023120000_fr5_fr6_search/migration.sql`), weighted
  title (A) > summary/source organisation (B) > extracted body text (C) so
  metadata hits outrank buried body-text hits in `ts_rank`. Prisma's schema
  DSL can declare the `tsvector` column type but not the trigger or the GIN
  index, which is why this phase needed its first real migration SQL file —
  see that file's header comment for why it's the *first* one (no
  `prisma migrate dev` baseline has ever been run in this sandbox, same as
  Phases 1-2 recorded).
- `SearchSynonym` model (FR-5.4/5.6) — Admin-editable `term` + `synonyms[]`
  rows, CRUD'd from `app/admin/search-synonyms/page.tsx` +
  `app/api/admin/search-synonyms/**`. A real table rather than a
  `SystemConfig` key because the task asked for real CRUD on it.
- `User.notifyPerItem Boolean @default(false)` (FR-6.5) — Member opt-in to
  per-item alerts instead of the daily digest; set from
  `app/(member)/settings/page.tsx`. `User.alternateNotificationEmail`
  (FR-6.8) already existed in the schema from before this phase — this
  phase just builds the settings UI and wires it into the digest.

### FR-5 Search & Discovery — what's built

- **FR-5.1 faceted browsing** — `app/api/search/route.ts` accepts `module`,
  `subcategoryId`, `dateFrom`/`dateTo` only; it has no parameter for
  Functional Group, Access Tier or jurisdiction, and the visible `accessTier`
  *set* for a given request comes solely from the new
  `lib/visibility.ts#visibleAccessTiersFor` chokepoint (added to the existing
  visibility module rather than re-deciding tier visibility in the route),
  so a Restricted item never even appears in an anonymous visitor's results.
- **FR-5.2/5.7 central + per-module search** — one route
  (`app/api/search/route.ts`) serves both: FR-5.7 is the same query with
  `?module=` pinned, deliberately kept as one code path per the task brief.
  `app/search/page.tsx` (central) and `app/modules/[module]/page.tsx`
  (per-module, FR-5.7 + FR-6.2's sort control) are the two UIs over it.
- **FR-5.3 full-text search over document contents** — real: `pdf-parse`
  (via its inner `lib/pdf-parse.js` module — the package's `index.js` has a
  top-level debug block that misfires under Next.js's webpack bundling and
  crashes `next build` trying to open a fixture PDF that isn't shipped;
  importing the inner module sidesteps it, noted in `lib/text-extract.ts`)
  and `mammoth` extract PDF/DOCX text at upload time into `searchText`,
  indexed via the `searchVector` trigger above. XLS/XLSX/PPT/PPTX have no
  lightweight pure-JS extractor wired in this phase — they still index on
  metadata (title/summary/source org) via the same tsvector, just not on
  body text; this is a documented gap, not a silent failure. OCR of scanned/
  image-only PDFs is explicitly out of scope per FR-5.3 itself — an empty
  extraction result is the correct, honest outcome, and nothing about the
  architecture (a plain `searchText` column, populated once before the
  trigger fires) precludes bolting an OCR step in later.
- **FR-5.4 synonym recognition** — `lib/search-synonyms.ts#expandQueryTerms`
  (unit-tested) matches the query against every `SearchSynonym` row's
  `term`+`synonyms` group in both directions and returns every matched
  phrase; `app/api/search/route.ts` ORs them together into the tsquery via
  `lib/search-query.ts#buildTsQueryExpression` (also unit-tested). The admin
  UI ships at `app/admin/search-synonyms/page.tsx`.
- **FR-5.5 relevance ranking, duplicate detection, related items, analytics**:
  - Relevance ranking: `ts_rank` over the weighted tsvector, selectable via
    `?sort=MOST_RELEVANT` (falls back to date order with no query — nothing
    to rank against — via `lib/search-query.ts#buildContentSortOrder`,
    unit-tested).
  - Duplicate/version detection: `lib/duplicate-detection.ts#
    findDuplicateCandidates` (unit-tested) — exact `ContentFile.checksumSha256`
    match, or same normalized title + source organisation + publication year
    within 1. This is wired as a reusable function but **not yet called from
    the submission/upload flow** to warn a submitter or Admin inline — the
    task scoped the heuristic itself as the deliverable; surfacing it as an
    actual warning in `app/(member)/submit/page.tsx` or the Admin queue is
    the natural next step and is flagged here rather than silently skipped.
  - Related-document suggestions: `app/api/items/[id]/route.ts` returns up
    to 5 same-module+same-subcategory published items, ordered by recency —
    a simple, honestly-documented heuristic (the schema has no "shared tags"
    concept on `ContentItem` to rank by instead).
  - Search analytics: every keyword search is logged to `SearchQueryLog`
    (already existed), with zero-result queries distinguishable by
    `resultCount: 0` — exactly FR-5.5's "logging of unmet queries".
- **FR-5.6 reconfiguration without rebuild** — confirmed by composition, no
  new mechanism needed: Subcategory CRUD already shipped in Phase 2, and
  FR-5.4's synonym table is Admin-editable per above. Both are data changes.

### FR-6 Content Display, Notification & Ordering — what's built

- **FR-6.1 Newly Added** — `lib/newly-added.ts#getNewlyAddedItems` (last 7
  days, `PUBLISHED`, top 2, newest first, filtered through
  `visibleAccessTiersFor`), exercised via `app/api/newly-added/route.ts` +
  a temporary `app/newly-added/page.tsx` since there is no home page yet to
  mount it on (per the task brief). The real home page (a later phase)
  should import `getNewlyAddedItems` directly rather than linking to this
  temporary page.
- **FR-6.2 default date order + sort control** — `lib/search-query.ts#
  buildContentSortOrder` (unit-tested) is the single query-builder every
  listing uses; `app/modules/[module]/page.tsx` exposes the Date/Most
  Viewed/Most Relevant control over it.
- **FR-6.3 item metadata display** — `components/ContentItemCard.tsx` (list
  view) and `app/items/[id]/page.tsx` (detail view) both show date posted,
  year of original publication, source organisation, the AIDA Endorsed tag
  where set, and the submitter's summary.
- **FR-6.4 download logging + visible count** — `app/api/items/[id]/
  download/route.ts` atomically increments `ContentItem.downloadCount` via
  Prisma's `increment`, logs every download to the existing `AuditEvent`
  table (action `content.download`), and **de-duplicates a client retry**
  within a 10-second window (same actor, or same IP for an anonymous
  visitor) by checking for a very recent matching `AuditEvent` before
  incrementing — documented in that route's comment as the "never
  double-count a retry" heuristic the task asked for. The count itself is
  rendered on both the card and the detail page.
- **FR-6.5/FR-6.8 digest notification** — `lib/notify.ts#
  notifyMembersOfPublication` runs on first publish
  (`app/api/content/[id]/approver-action/route.ts`, guarded so a
  FR-10.3 republish after route-for-update does not re-notify): every active
  Member is partitioned (`lib/digest.ts#partitionRecipients`, unit-tested)
  into immediate-send (their `notifyPerItem` opt-in, FR-6.5) or a `PENDING`
  `EMAIL`/`CONTENT_PUBLISHED` `Notification` row per item for the batch
  (everyone else). `worker/jobs/digest.ts` is a new BullMQ repeatable job
  (daily at 07:00, registered in `worker/index.ts` alongside the existing
  weekly link-check job) that groups every still-`PENDING` row by user
  (`lib/digest.ts#groupPendingNotificationsByUser`, unit-tested) and sends
  one email per user listing every item, to both the registered and (FR-6.8)
  alternate address (`lib/digest.ts#recipientAddresses`, unit-tested),
  marking rows `SENT` or leaving them for retry on `FAILED`. The Member
  settings UI for both the opt-in and the alternate address is
  `app/(member)/settings/page.tsx` + `app/api/settings/route.ts`.
- **FR-6.6 in-browser rendering + access gating**:
  - PDF and images: native `<iframe>`/`<img>` against the new streaming
    route (`components/MediaPlayer.tsx`).
  - MP4/MP3: embedded `<video>`/`<audio>`, pointed at
    `app/api/items/[id]/stream/route.ts`, which redirects to a short-lived
    presigned S3/MinIO GET URL (`lib/storage.ts#presignDownloadUrl`) —
    S3/MinIO honour `Range` headers on a presigned GET natively, which is
    what lets the player seek without downloading the whole file first; the
    task brief explicitly allows a signed-URL approach as an alternative to
    a streaming proxy route, and this is that path. **Not exercised against
    a live MinIO in this sandbox** — same caveat as Phase 2's upload
    pipeline.
  - Office formats (DOC/DOCX/PPT/PPTX/XLS/XLSX): `MediaPlayer` has a real,
    pluggable `previewPdfUrl` prop that renders exactly like a native PDF
    once populated — but the actual Office-to-PDF conversion step
    (LibreOffice/unoconv/a cloud conversion service) is **not built**: no
    such service is available in this sandbox, and standing one up is
    genuinely separate infrastructure, not a code gap. Until that pipeline
    exists, the component shows "preview unavailable, download instead"
    rather than crashing or faking a broken embed, exactly as the task
    brief asked.
  - SCORM 1.2/2004: `components/ScormPlayer.tsx` is a **real, minimal SCORM
    RTE shim** — it implements the actual `API` (1.2) and `API_1484_11`
    (2004) JavaScript objects a SCO discovers via `window.parent` (ADL's
    standard algorithm), with `Initialize/GetValue/SetValue/Commit/
    Terminate/GetLastError` etc. all genuinely functional, not stubs that
    always return success. Per FR-6.6's own note ("because Member logins are
    shared per Discom, SCORM playback need not record per-learner completion
    or scores"), the CMI data model lives in `sessionStorage` for the
    session only, not persisted server-side. What's **not built**: a
    server-side unzip-and-serve step for the uploaded SCORM `.zip` so the
    SCO's HTML actually has a URL to launch from — that needs a storage
    location that can host arbitrary static files per package, which is its
    own piece of infrastructure beyond this phase's scope. The component's
    `launchUrl` prop is exactly the hook that step should fill in; until
    then it shows a clear "not unpacked for in-browser launch" message
    rather than an iframe pointed at nothing.
  - Access gating: `lib/download-auth.ts#canDownloadOrStream` (unit-tested)
    is the single chokepoint both the download and stream routes call — it
    reuses `lib/visibility.ts#canAccessRestrictedItem` rather than
    re-deciding the Public/Restricted rule, and additionally refuses
    anything not `PUBLISHED` or whose file hasn't cleared the FR-3.11
    malware scan.
- **FR-6.7 useful/not-useful feedback** — `app/api/items/[id]/feedback/
  route.ts` (POST for a Member, upserting into the existing `ItemFeedback`
  model so a second submission updates rather than duplicates; GET
  restricted to Admin/Reviewer/Approver) + a widget on
  `app/items/[id]/page.tsx`. Feeds FR-11.3 later, unchanged from the
  existing model — no new plumbing needed there.

### A new identity-resolution helper, and why

`lib/optional-identity.ts` is new: every route in this phase (`/api/search`,
`/api/items/**`, `/api/newly-added`, `/api/settings`) must work for an
anonymous visitor (FR-13.5) but behave differently once logged in (FR-3.3,
FR-6.6), so none of them can sit behind `middleware.ts`'s
`ROUTE_ROLE_GUARDS` the way Phase 2's `/api/content` routes do (that list is
for routes that *require* a specific role — adding these there would 403 an
anonymous request that is supposed to succeed). `optionalIdentity` resolves
the session cookie directly against the DB (the same check `middleware.ts`
does for guarded routes) and returns `null` instead of blocking when there
is no session, rather than trusting the `x-drr-user-id`/`x-drr-login-type`
headers `lib/request-identity.ts` reads (those are only safe to trust on a
route middleware already gated).

### Explicitly stubbed / deferred (next engineer, please read)

- **No live Postgres in this sandbox** (same as every prior phase) — the
  FR-5.3 tsvector/GIN/trigger migration, the raw-SQL `ts_rank` search query,
  and every other new Prisma call in this phase are real code, verified by
  `tsc --noEmit` and `next build`, but not exercised against an actual
  database. `app/api/search/route.ts` fails closed with a 503 and an honest
  message if the query throws (e.g. the migration hasn't been applied yet),
  rather than silently returning wrong results.
- **No live MinIO/S3** in this sandbox — the FR-6.6 streaming redirect
  (`lib/storage.ts#presignDownloadUrl`) is real SDK code, not exercised
  end-to-end, same caveat as Phase 2's upload pipeline.
- **Office-to-PDF conversion** is not implemented (needs LibreOffice/unoconv
  or a cloud service this sandbox doesn't have) — `MediaPlayer`'s
  `previewPdfUrl` prop is the ready-to-fill pluggable hook.
- **SCORM package unzip-and-serve** is not implemented — the RTE shim
  (`components/ScormPlayer.tsx`) is real and complete; only the "get the
  SCO's launch HTML a URL to load" step is missing, same kind of gap as
  Office conversion above.
- **XLS/XLSX/PPT/PPTX body-text extraction** is not wired (no lightweight
  pure-JS extractor added for these formats this phase) — metadata still
  indexes for these formats, just not file contents.
- **Duplicate/version detection is not yet surfaced in the UI** —
  `lib/duplicate-detection.ts` is built and unit-tested but not called from
  the submission/admin-queue flow to actually warn anyone; it's the
  ready-to-import building block, same pattern as prior phases.
- **No admin UI to review `SearchQueryLog`'s zero-result queries** — the
  logging itself (FR-5.5) is real and happening; a dashboard over it is a
  natural FR-11 (Analytics/KPI) phase task, not built here.
- **Member feedback has no rate limiting/edit history** — an upsert means a
  Member's second submission silently replaces their first; this is a
  reasonable minimum for FR-6.7 but has no audit trail of changed feedback.

### Tests

`npm run test`: **112/112 passing** (the prior 79 plus 33 new —
`tests/search-synonyms.test.ts`, `tests/duplicate-detection.test.ts`,
`tests/search-query.test.ts`, `tests/digest.test.ts`,
`tests/download-auth.test.ts`). `npx tsc --noEmit` is clean. `npx next
build` completes with zero errors (including a new, phase-specific fix:
`pdf-parse`'s package entry point has to be imported via its inner
`lib/pdf-parse.js` module rather than `pdf-parse` itself — see the FR-5.3
section above — otherwise `next build` crashes trying to execute that
package's debug-mode fixture read during static analysis). Every new GET
route that reads Prisma/request state has `export const dynamic =
'force-dynamic'`, matching the Phase 2 convention. As with every prior
phase, API routes are not unit-tested directly (they need a live Postgres
to be meaningful); the pure logic underneath them
(`lib/search-synonyms.ts#expandQueryTerms`, `lib/search-query.ts`,
`lib/duplicate-detection.ts`, `lib/digest.ts`, `lib/download-auth.ts`) is
fully unit-tested instead.

## Phase 4 — FR-7 (Technology Demonstration Gallery), FR-8 (Experts & Go-To Discom Partner), FR-9 (AIDA Endorsed Designation)

### Schema changes made in this phase (additive only)

- `TechnologyListing.designatedReviewerId`/`designatedApproverId`,
  `ExpertProfile.designatedReviewerId`/`designatedApproverId`,
  `DiscomWorkListing.designatedReviewerId`/`designatedApproverId` — FR-7.3/
  FR-8.4/FR-8.10 all explicitly require "the same Admin -> Reviewer ->
  Approver workflow as FR-4", which needs somewhere to record who is
  currently assigned, the same way `ContentItem` already does. These are
  plain scalar columns, deliberately **not** `@relation` fields back to
  `User` (unlike `ContentItem`'s named relations) — adding three more named
  relations per model would multiply `User`'s relation list for no
  behavioural benefit; referential integrity for these is enforced in
  application code (`lib/generic-workflow-service.ts`) the same way the
  transition graph itself already is, not by the DB. Documented here as a
  deliberate, lighter-weight choice for this phase's three newer models.
- `ExpertProfile.consentWithdrawalDeletionDueAt`, `ExpertProfile.piiDeletedAt`
  — FR-8.3's "delete within 2 working days of withdrawal, unless needed for
  audit trail" needs a stored deadline and a tombstone marker; the row and
  its `WorkflowEvent` history are never hard-deleted.
- Migration SQL:
  `prisma/migrations/20261023130000_fr7_fr8_fr9_gallery_experts_discom_partner/migration.sql`
  (same "no live Postgres, no baseline yet" caveat as every prior phase's
  migration file — fold into a real `prisma migrate dev --create-only` diff
  once a baseline exists).

### FR-7 Technology Demonstration Gallery — what's built

- `app/admin/gallery/new/page.tsx` + `app/api/gallery/route.ts` (POST):
  Admin-only entry form capturing the provider's written profile, field-
  deployment evidence, technical validation summary and fee/paid-placement
  terms (FR-7.1/7.2) — no self-service provider account exists anywhere in
  this codebase, matching SRS 2.3.
- `lib/generic-workflow-service.ts` + `app/api/gallery/[id]/action/route.ts`:
  the same Admin -> Reviewer -> Approver graph as FR-4, reusing
  `lib/workflow.ts`'s transition table directly rather than duplicating it
  (see "the generalized workflow engine" section below) — FR-7.3.
- `app/gallery/[id]/page.tsx`: FR-7.4's two requirements are both structural,
  not just a label — a fixed "PAID PLACEMENT" banner, and the provider's own
  claims (`profileText`) rendered in a visually distinct section (plain
  border) from independently evidenced field-deployment/technical-validation
  facts (`fieldDeploymentEvidence`/`technicalValidationSummary`, rendered in
  a green-bordered section with its own heading).
- `app/api/gallery/[id]/files/{presign,complete}/route.ts` +
  `app/api/gallery/[id]/files/[fileId]/route.ts`: MP4 demo video (up to the
  existing 1GB `MEDIA` default, Admin-overridable the same as FR-3.5) and
  supporting PPT/PPTX/PDF/JPG/PNG, reusing `lib/file-validation.ts`,
  `lib/storage.ts` and `lib/malware-scan.ts` outright rather than
  reimplementing them — parallel routes to `app/api/content/upload/**`
  rather than forcing a `TechnologyListing` through the `ContentItem`-shaped
  upload flow. `components/MediaPlayer.tsx` gained one new optional prop
  (`streamUrlOverride`) so the same player serves both `ContentItem` and
  `TechnologyListing` files (FR-7.5/FR-6.6) — **not exercised against a live
  MinIO/ClamAV in this sandbox**, same caveat as every prior phase's upload
  pipeline.
- Published attribution — provider organisation, category (`subjectArea`),
  date of listing (`createdAt`) — shown on the detail page (FR-7.6).
- `lib/gallery-financial-interest.ts` + `app/api/gallery/[id]/financial-interest/route.ts`:
  FR-7.7's hard gate. `assertFinancialInterestDeclared` is called inside
  `app/api/gallery/[id]/action/route.ts` **before** any transition is
  attempted, re-derived from the persisted
  `financialInterestDeclaredBy{Reviewer,Approver}` booleans — never from
  anything the action request body claims — so a direct API call cannot
  bypass it; only the `/financial-interest` endpoint itself can ever flip
  those booleans, and only the acting Reviewer/Approver can flip their own.
  Unit-tested in `tests/gallery-financial-interest.test.ts`.
- `lib/system-config.ts#getGalleryQualifyingCriteria/setGalleryQualifyingCriteria`
  (`SystemConfig['gallery.qualifyingCriteria']`) + `app/api/admin/system-config/gallery-criteria/route.ts`:
  Admin-editable guidance text shown to Admin at entry time (FR-7.8). **This
  is deliberately guidance, not a hard validation rule** — see the comment
  in `lib/system-config.ts` for why (the SRS says AIDA will revise these
  criteria over time, and a hard-coded pass/fail check would need a redeploy
  every time they changed, defeating the point of `SystemConfig`). The
  actual accept/reject judgement stays with the human Admin/Reviewer/
  Approver, same as the rest of this qualitative review workflow.
- FR-7.9 member-only gating — see the shared cross-cutting section below.

### FR-8 Experts and Go-To Discom Partner — what's built

- `app/admin/experts/new/page.tsx` + `app/api/experts/route.ts` (POST):
  Admin enters an Expert's name, present organisation, years of experience,
  email, area(s) of expertise (Appendix B) and supporting credentials, and
  records which fields the expert consented to display via a checkbox list
  (FR-8.1/8.2).
- `lib/expert-consent.ts#redactExpertProfileForViewer`: the FR-8.2 "only
  consented fields appear on the published profile" rule is enforced **at
  render time**, in both `app/api/experts/route.ts` (GET, for a Member) and
  `app/api/experts/[id]/route.ts` (GET), not only at entry time — a Member
  never receives the raw row, only the redacted shape, regardless of what a
  future edit path might fail to re-check. Unit-tested in
  `tests/expert-consent.test.ts`, including the FR-8.3 "withdrawn consent
  blanks every consentable field even if `consentFields` still lists them"
  case and the FR-8.6 "`underUpdate` always passes through" case.
- `app/api/experts/[id]/consent-withdraw/route.ts` (Admin-only) + FR-8.3:
  withdrawal is two things, done atomically: (1) `consentWithdrawnAt` is set
  immediately, which the redaction function above treats as "no fields
  consented at all" — the profile is effectively hidden from any Member the
  instant this call returns, with no separate "unpublish" step needed; (2) a
  one-shot, delayed BullMQ job
  (`worker/jobs/expert-pii-deletion.ts#createExpertPiiDeletionQueue`,
  registered in `worker/index.ts`) is scheduled for the computed deadline
  (`lib/pii-deletion.ts#expertPiiDeletionDeadline`) to null the PII fields
  (`name`, `email`, `supportingCredentials`) — **the row and its
  `WorkflowEvent` history are never hard-deleted**, satisfying FR-8.3's
  "unless needed for audit trail" carve-out as a tombstone, not a true
  delete. **The exact "2 working days" rule used**: calendar days minus
  Saturday/Sunday, with **no public holiday calendar modelled** — the SRS
  does not specify one, and a DISCOM holiday calendar varies by state, so
  hard-coding one would be its own silent, undocumented assumption; this
  choice is recorded in `lib/pii-deletion.ts`'s own comment and
  unit-tested in `tests/pii-deletion.test.ts` (including a case that spans a
  weekend). **Not exercised against a live Redis in this sandbox** — the
  deadline is still persisted on the row regardless, so a manual or retried
  enqueue can still meet it even if the live job never ran here.
- `lib/generic-workflow-service.ts` + `app/api/experts/[id]/action/route.ts`:
  the same Admin -> Reviewer -> Approver workflow as FR-4 (FR-8.4). An edit
  applied while the profile is already `PUBLISHED` sets `underUpdate: true`
  automatically (cleared on the next `publish`), so `app/experts/page.tsx`
  can show "under update" (FR-8.6) — logic unit-tested indirectly via
  `redactExpertProfileForViewer`'s `underUpdate` pass-through test, and
  directly exercisable via the route's own `underUpdate` assignment.
- `app/experts/page.tsx`: member-only Experts module page, filterable by
  present organisation (`?organisation=` query param, case-insensitive
  substring match) so a Discom can find its recommended contacts per
  expertise area; a non-Discom expert is simply listed under whatever
  organisation name Admin entered — "Other organisations/specific name if
  known" (FR-8.5) is realised as "type any organisation name into the same
  filter box", not a separate UI concept, since the underlying data model
  has no Discom/non-Discom split beyond the existing `isDiscomOrganisation`
  flag (which is shown, not filtered on, to keep the filter a single text
  box rather than two).
- `app/go-to-discom-partner/page.tsx` + `app/admin/member-website-links/page.tsx`
  + `app/api/go-to-discom-partner/website-links/**`: direct website link to
  every member Discom + every other member organisation, Admin-maintained
  via immediate CRUD on the existing `MemberWebsiteLink` model (FR-8.7). This
  list deliberately has **no FR-4-style review workflow** — the SRS does not
  ask for one on this specific directory (unlike the two "listing" content
  types elsewhere in FR-7/FR-8), and a maintained link directory is
  operationally a directory, not reviewed content; documented here as a
  deliberate scope boundary rather than a silent omission.
- `app/admin/discom-work-listings/new/page.tsx` +
  `app/api/go-to-discom-partner/work-listings/**` (+ `/[id]/action`): Discom
  name (via a real `organisationId` FK — see the new
  `app/api/admin/organisations/route.ts` helper listing endpoint this needed
  and didn't exist before), area of work (research/pilot/deployment/other),
  work title, point-of-contact email (Appendix E), Admin-entered (FR-8.9),
  routed through the same generalised Admin -> Reviewer -> Approver workflow
  as everything else in this phase (FR-8.10).
- FR-8.5/FR-8.8 member-only gating — see the shared cross-cutting section
  below.

### FR-9 AIDA Endorsed Designation — what's built

- `lib/aida-endorsement.ts`: `assertCanConfirmAidaEndorsed` (Approver only)
  and `assertCanFlagAidaEndorsedCandidate` (Reviewer or Admin, per FR-2.4's
  existing Admin/Reviewer equivalence) are explicit, testable chokepoints —
  wired into `app/api/content/[id]/approver-action/route.ts` (before setting
  `aidaEndorsed: true`) and `app/api/content/[id]/reviewer-action/route.ts`
  (before setting `aidaEndorsedCandidate`) respectively, on top of (not
  instead of) those routes' existing role guards, so the authorization rule
  is testable in isolation rather than only implicit in "this route already
  requires APPROVER". Unit-tested in `tests/aida-endorsement.test.ts`.
- FR-9.1: the Approver queue's existing "Apply AIDA Endorsed tag on publish"
  checkbox (built in Phase 2) is the deliberate, opt-in control this
  requires — it was never a default, and Phase 2 already wired the boolean
  through; this phase adds the explicit authorization chokepoint behind it
  and the fixed-disclaimer badge in front of it (see FR-9.3 below).
- FR-9.2: `app/reviewer/queue/page.tsx` gained a "Flag as AIDA Endorsed
  candidate" checkbox (sent as `aidaEndorsedCandidate` on `FORWARD`,
  persisted via `lib/validation.ts#reviewerDecisionSchema`); the candidate
  flag is purely advisory — `app/approver/queue/page.tsx` displays it (via
  `<AidaEndorsedBadge candidate />`) but the Approver's own "Confirm AIDA
  Endorsed" checkbox is entirely independent and defaults to unchecked
  regardless of the candidate flag, so the Approver can always publish
  without it.
- `components/AidaEndorsedBadge.tsx`: one component, used from
  `components/ContentItemCard.tsx`, `app/items/[id]/page.tsx` and
  `app/approver/queue/page.tsx` (candidate variant), with the exact FR-9.3
  disclaimer wording built into a `title` attribute and an expandable panel
  — nowhere re-types the disclaimer text, so it cannot drift between views.
  (The Gallery itself has no `aidaEndorsed` field in this phase's schema —
  FR-9's designation lives on `ContentItem`; if a later phase extends AIDA
  Endorsed to Gallery listings, this same badge component is the one to
  reuse.)
- `lib/system-config.ts#getAidaEndorsedCriteria/setAidaEndorsedCriteria`
  (`SystemConfig['aida.endorsedCriteria']`) + `app/api/admin/system-config/aida-criteria/route.ts`:
  ITPED-administrator-editable criteria guidance (FR-9.4), same
  "guidance, not hard validation" rationale as FR-7.8's Gallery criteria —
  see that section above. GET is reachable by Admin/Reviewer/Approver (a
  dedicated `lib/rbac.ts#ROUTE_ROLE_GUARDS` entry ahead of the general
  `/admin` Admin-only guard, since Reviewer/Approver need to read this
  guidance too); PUT remains Admin-only.

### The generalized workflow engine (why no duplication)

`lib/workflow.ts`'s transition graph (`GRAPH`/`TRANSITION_ACTORS`,
`transition()`) was already generic over `WorkflowState` + a
`WorkflowActor` string — it has no compile-time dependency on `ContentItem`
at all. Only `lib/content-workflow-service.ts#applyTransition` was
hard-wired to `prisma.contentItem`. Rather than duplicate that one
model-specific half three times (once per `TechnologyListing`/
`ExpertProfile`/`DiscomWorkListing`), `lib/generic-workflow-service.ts#applyGenericTransition`
reuses `lib/workflow.ts#transition` directly and only generalises the
"update this Prisma model + write the matching polymorphic `WorkflowEvent`
FK column" half via a small per-kind lookup table. This is exactly what
FR-7.3/FR-8.4/FR-8.10 asked for ("the same ... workflow as FR-4") — one
transition graph, three thin adapters, not three copies of the graph. It is
unit-tested against a lightweight fake Prisma client in
`tests/generic-workflow-service.test.ts` (no live DB), matching how every
prior phase's pure-logic modules are tested, and specifically asserts the
same `UnauthorizedTransitionError`/illegal-jump behaviour `tests/workflow.test.ts`
already covers for `ContentItem`, now reused rather than re-proven
separately per model.

One asymmetry worth flagging: unlike `ContentItem` (whose first state
transition is `DRAFT -> SUBMITTED` by the Member submitter), these three
modules have no submitter distinct from Admin — Admin both creates the
`DRAFT` and is the one who "forwards" it. Since the graph has no direct
`DRAFT -> UNDER_REVIEW` edge (it mirrors FR-4's Member-submits-first shape),
each `[id]/action` route chains the two legal hops
(`DRAFT -> SUBMITTED -> UNDER_REVIEW`) in one Admin "forward" call rather
than exposing a pointless separate "submit" step nobody else would ever
call. This is implemented identically (and commented identically) in all
three `[id]/action` routes.

### Cross-cutting: member-only gating for FR-7/FR-8 (FR-7.9, FR-8.5, FR-8.8, FR-13.6)

**The mechanism**: `lib/rbac.ts#ROUTE_ROLE_GUARDS` gained six new prefix
entries — `/gallery`, `/experts`, `/go-to-discom-partner` (pages) and
`/api/gallery`, `/api/experts`, `/api/go-to-discom-partner` (API) — each with
`allowed: ['MEMBER', 'ADMIN', 'REVIEWER', 'APPROVER']`. This is deliberately
**not** a new bespoke concept: it is the exact same chokepoint every other
role-gated prefix in this app already goes through (`middleware.ts` +
`roleGuardForPath`), extended rather than duplicated, per the task brief.
Because the allowed list is "every real `LoginType`", an anonymous request
(no valid session at all) can never match it — `middleware.ts` redirects a
page request to `/login` and 403s an API request, exactly like every other
guarded prefix, before any handler under these six prefixes ever runs.
`lib/member-only-gate.ts` adds `isMemberOnlyGateSatisfied()` /
`requireMemberOrPrivileged()` as defense-in-depth for in-handler checks (and
as the one place this rule is unit-testable without a live Next.js server +
Postgres, neither of which exists in this sandbox) — every new route handler
in this phase also calls `requestIdentity`/`optionalIdentity` itself and
returns 403/404 for an anonymous or under-entitled caller, so the gate is
enforced at two independent layers (middleware prefix + in-handler check),
not one.

**How this was tested** (no live server/DB in this sandbox, so this is the
honest scope of "tested" here): `tests/member-only-gate.test.ts` asserts, for
each of the six acceptance-criteria routes named in the task brief —
gallery listing (`/gallery`), gallery detail (`/gallery/:id`), gallery
file/stream (`/api/gallery/:id/files/:fileId`), experts list (`/experts`),
expert detail (`/api/experts/:id`), go-to-discom-partner (`/go-to-discom-partner`)
— that `lib/rbac.ts#roleGuardForPath` (the exact function `middleware.ts`
calls) returns a guard whose `allowed` list is non-empty and covers every
`LoginType`, meaning an identity-less (anonymous) request can never satisfy
it; it additionally asserts all six prefix entries exist verbatim in
`ROUTE_ROLE_GUARDS` with the identical four-role allow-list, so none of them
can silently diverge from the others. Combined with every new GET/action
route handler's own `requestIdentity`/`optionalIdentity` check (every one of
which returns `403`/`404`, never the real data, for a null identity — visible
by inspection in each route file listed above), this is as rigorous a
confirmation as is possible without a running Postgres + HTTP server: the
*logic* that decides "is this visitor entitled at all" is proven correct and
exercised by a real unit test, and it is wired into every code path (prefix
guard and in-handler check) that could possibly serve this content. The
honest gap: there is no live end-to-end HTTP test in this sandbox that
actually curls `/gallery/some-id` with no cookie and asserts a 307/403 over
the wire — that is the natural first smoke test to run once
`docker-compose.yml`'s stack (or any live deployment) is up, exactly the same
caveat every prior phase has recorded for its own API routes.

**Search/sitemap exclusion**: confirmed by inspection, not a new mechanism —
`app/api/search/route.ts` and `lib/newly-added.ts` (FR-5/FR-6) only ever
query `prisma.contentItem`/`prisma.$queryRaw` against `ContentItem`'s own
table; `TechnologyListing`, `ExpertProfile` and `DiscomWorkListing` are
different Prisma models entirely and are structurally unreachable from
either code path — there was nothing to add an exclusion *to*. No sitemap
exists yet in this codebase (confirmed via `app/sitemap.ts`/`app/sitemap.xml`
absence); when one is built in a later phase, it must only ever enumerate
`ContentItem` the same way search already does, and must never iterate
`TechnologyListing`/`ExpertProfile`/`DiscomWorkListing` — flagged here for
whoever builds it.

### Explicitly stubbed / deferred (next engineer, please read)

- **No dedicated admin/reviewer/approver queue UI for Gallery/Experts/Go-To
  Discom Partner** — the `[id]/action` API routes fully implement the FR-7.3/
  FR-8.4/FR-8.10 workflow (forward/return/reject/publish, financial-interest
  gate, assignment), but there is no queue *page* like
  `app/reviewer/queue/page.tsx` listing pending `TechnologyListing`/
  `ExpertProfile`/`DiscomWorkListing` rows for a Reviewer/Approver to act on
  through a UI — they're reachable today only by calling the API routes
  directly (e.g. via the Admin "new" pages' own follow-up instructions, or a
  REST client). Building three more queue pages following
  `app/reviewer/queue/page.tsx`'s exact pattern is the natural next step;
  flagged here rather than silently left out, the same way Phase 2 flagged
  its own admin-page polish gap.
- **No live Postgres/Redis/MinIO/ClamAV in this sandbox** (same caveat as
  every prior phase) — the Gallery file upload/stream routes, the
  consent-withdrawal BullMQ job, and every new Prisma call in this phase are
  real code verified by `tsc --noEmit` and `next build`, not exercised
  end-to-end.
- **`next build` emits one new harmless warning**: `worker/jobs/expert-pii-deletion.ts`
  pulls in `bullmq`'s optional `@valkey/valkey-glide` dependency (not
  installed, and not needed — this app only uses BullMQ's Redis/ioredis
  path) because `app/api/experts/[id]/consent-withdraw/route.ts` imports it
  directly to enqueue the delayed job inline. Build still completes
  successfully; this is a module-resolution warning, not an error, and
  matches this app's existing tolerance for "optional infra not present in
  this sandbox" warnings elsewhere.
- **`DiscomWorkListing.areaOfWork`** is stored as a free-text-compatible
  string (validated against a fixed `RESEARCH`/`PILOT`/`DEPLOYMENT`/`OTHER`
  zod enum at the API boundary in `lib/validation.ts`, not a Prisma enum) —
  the schema's pre-existing column was already a plain `String`, so this
  phase kept it additive rather than migrating it to a new Prisma enum.
- **No seeded fixtures** for manually exercising any of this phase's
  workflows locally — same chicken-and-egg note every prior phase has
  recorded for the missing `prisma/seed.ts`.
- **Gallery qualifying criteria and AIDA Endorsed criteria are plain text
  blobs**, not a structured checklist the System could validate against —
  deliberate, per FR-7.8/FR-9.4's own framing (the decision stays human); a
  future phase could add structure (e.g. a checklist of criteria items) on
  top of the same `SystemConfig` keys without a schema change.

### Tests

`npm run test`: **145/145 passing** (the prior 112 plus 33 new —
`tests/generic-workflow-service.test.ts`,
`tests/gallery-financial-interest.test.ts`, `tests/expert-consent.test.ts`,
`tests/pii-deletion.test.ts`, `tests/aida-endorsement.test.ts`,
`tests/member-only-gate.test.ts`). `npx tsc --noEmit` is clean. `npx next
build` completes successfully (one new harmless `bullmq` optional-dependency
warning, see above — not an error, zero build failures). Every new GET route
that reads Prisma/request state has `export const dynamic = 'force-dynamic'`,
matching the established convention. As with every prior phase, the new API
routes are not unit-tested directly (they need a live Postgres to be
meaningful); the pure logic underneath them
(`lib/generic-workflow-service.ts`, `lib/gallery-financial-interest.ts`,
`lib/expert-consent.ts`, `lib/pii-deletion.ts`, `lib/aida-endorsement.ts`,
`lib/member-only-gate.ts`) is fully unit-tested instead, matching this
phase's brief.

## Phase 5 — FR-11 (KPI Monitoring Dashboard), FR-12 (Reporting & Audit Trail), FR-13 (Public/Non-Member Access)

### Schema changes made in this phase

None. Every model FR-11/FR-12/FR-13 needed (`SearchQueryLog`, `WorkflowEvent`,
`AuditEvent`, `ManualKpiEntry`, `AnonymousDownloadLog`, `ContentItem.publicTeaser`,
`.downloadCount`, `.viewCount`) already existed from Phases 2-4; this phase is
entirely new `lib/`/`app/` code plus one new `SystemConfig` key
(`anonymous.downloadLimitPerHour`), the same "admin-configurable without
redeploy" pattern every prior phase's `SystemConfig` keys use.

### FR-13.2/FR-13.3: the public-view chokepoint (read this first — it's the security boundary)

`lib/visibility.ts#getPublicView(item, viewer)` is the single function that
decides, for one `ContentItem`, whether an anonymous visitor gets `'full'`
(Public item — every FR-13.2 field, including the documented FR-13.2
EXCEPTION that Functional Group *is* shown on a Public item to an anonymous
visitor, unlike FR-3.3's general rule, implemented as one extra condition
inside `redactForViewer` rather than a second code path), `'teaser'`
(Restricted + `publicTeaser=YES` — `buildTeaserView` constructs the teaser
shape field-by-field, so a file/filename/download link/preview/full summary
can never leak into it by accident, since nothing copies the source object
wholesale), or `'hidden'` (Restricted + `publicTeaser` NO or UNSET — the item
is refused with a 404/403 depending on the caller, exactly as if it did not
exist). A logged-in viewer (Member or privileged) always gets `'full'`,
deferring to the existing FR-3.3 `redactForViewer` rule for field-level
redaction, unchanged from Phase 2.

Every anonymous-reachable surface in this phase was updated to call this
single function rather than re-deriving the tri-state rule:
- `app/api/items/[id]/route.ts` — item detail; `'hidden'` returns 403,
  `'teaser'` returns the teaser shape with `related: []` (no related-items
  rail — a teaser is a "log in" prompt, not a browsing surface), `'full'`
  behaves exactly as Phase 3 built it.
- `app/api/search/route.ts` — the WHERE clause itself now admits
  `accessTier='RESTRICTED' AND publicTeaser='YES'` for an anonymous caller
  (previously excluded entirely), and every row is then mapped through
  `getPublicView` before being returned — a `'hidden'` row is never selected
  in the first place (the SQL condition already excludes it), so it cannot
  appear in `totalCount`, a facet count, or a zero-vs-nonzero search-log
  signal either.
- `lib/newly-added.ts#getNewlyAddedItems` — same treatment for the FR-6.1/
  FR-13.1 "Newly Added" strip.
- `components/ContentItemCard.tsx` / `app/items/[id]/page.tsx` — both render
  a distinct, visually-marked teaser block (dashed border, "log in" label,
  link to `/login`) when `item.isTeaser` is set, never the normal full-item
  layout with blank/missing fields.

**Unit-tested across the full matrix** in `tests/get-public-view.test.ts`:
Public × {YES,NO,UNSET} × {anonymous,Member,Admin} and Restricted ×
{YES,NO,UNSET} × {anonymous,Member,Admin} — 14 cases, including explicit
assertions that `files`, `downloadCount`, `accessTier` and `functionalGroup`
are `undefined` on a teaser object (not just "the UI doesn't render them" —
they are genuinely absent from the object the route returns).

### FR-13.4 hard gate: publicTeaser required before forwarding a Restricted item

Previously (Phase 2/4) `publicTeaser` existed on the schema but nothing ever
checked it — a Reviewer could forward a Restricted item to Approver while it
sat at the `UNSET` default forever, silently defeating FR-13.3's
teaser/hidden rule (an item stuck at UNSET is permanently hidden from
anonymous visitors, which is a safe default but not the Reviewer's actual
decision). `lib/public-teaser-gate.ts#assertPublicTeaserSetBeforeForward` is
now called in `app/api/content/[id]/reviewer-action/route.ts` immediately
before the `UNDER_REVIEW -> PENDING_APPROVAL` transition — a direct API call
that skips the Reviewer-queue UI cannot bypass it, since the check reads the
item's *persisted* `publicTeaser` value (optionally just updated by the same
request's `publicTeaser` field, applied first), not anything the request
merely claims. `app/reviewer/queue/page.tsx` gained the actual Yes/No control
so a Reviewer sets this in the normal course of forwarding, not as an
afterthought. Unit-tested in `tests/public-teaser-gate.test.ts`.

### FR-11.2 turnaround time — computed, not newly tracked

`lib/kpi/turnaround.ts#computeTurnaround` derives Admin/Reviewer/Approver
turnaround purely from the existing `WorkflowEvent` history (no new tracking
field, per the task's explicit instruction) — total time from the most
recent "entered SUBMITTED" event to the final decision
(APPROVED/PUBLISHED/REJECTED), split into three stage durations (Admin's own
SUBMITTED→UNDER_REVIEW hop, Reviewer's own UNDER_REVIEW→PENDING_APPROVAL hop,
Approver's own PENDING_APPROVAL→decision hop). Documented, deliberately
simple rules for the ambiguous cases a real governance history produces:
resubmission after `RETURNED` resets the measurement window to the latest
submission (not the item's entire lifetime), and a `PENDING_APPROVAL <->
UNDER_REVIEW` loop before the final decision is reflected in the Approver
stage's duration (measured from the *last* hand-off into PENDING_APPROVAL),
not silently dropped or double-counted. `computeTurnaroundByItem` groups a
flat `WorkflowEvent` query by `contentItemId` for the dashboard's aggregate
view; `averageHours` ignores items with no decision yet rather than treating
them as zero. Unit-tested in `tests/kpi-turnaround.test.ts` (7 cases,
including the resubmission and loop scenarios above).

### FR-11.3/FR-11.4 KPI dashboard

`lib/kpi/aggregate.ts#getKpiSnapshot` is the single aggregator
(`app/admin/kpi-dashboard/page.tsx` and `app/api/admin/kpi/export/route.ts`
both call it, so the on-screen numbers and the CSV export can never drift):
launch (published items, active Members), usage split public-vs-Member
(FR-13.8 — `SearchQueryLog.isAnonymous` for searches, `AuditEvent.actorId`
null-vs-set for views/downloads), content-quality (FR-6.7 `ItemFeedback`
useful/not-useful ratio), the FR-11.2 turnaround averages, and a storage
line comparing the live `sum(ContentFile.sizeBytes)` against the SRS 6.1
Year-1 baseline constants (`YEAR_1_STORAGE_BASELINE_RAW_BYTES` /
`..._WITH_OVERHEAD_BYTES`, the documented midpoints of the SRS's 15-18GB/
30-35GB ranges — this app has no visibility into actual backup/replication
overhead, so the "with overhead" figure is shown as the SRS's own estimate,
not something this code measures). Impact KPIs the System cannot measure
(FR-11.3's own example: time saved, reduction in duplicate queries) are
entered through a plain form on the same dashboard page into the existing
`ManualKpiEntry` model (`POST /api/admin/kpi`) and listed alongside, never
merged into, the computed numbers. `GET /api/admin/kpi/export` streams the
same snapshot flattened to CSV (FR-11.4) via `lib/kpi/aggregate.ts#kpiSnapshotToCsv`.
Like every other DB-backed route in this app, `getKpiSnapshot` is real Prisma
code not exercised against a live Postgres in this sandbox; the pure
computation it leans on (`lib/kpi/turnaround.ts`) is fully unit-tested
instead, matching the established convention.

### FR-12.1 audit trail: content transitions now also reach AuditEvent

Phase 2/4 already wrote every state transition to `WorkflowEvent` (the
content-specific trail) but only *edits* (not the transition itself) to
`AuditEvent` (the cross-cutting log) in the admin/reviewer/approver action
routes. This phase adds a `recordAuditEvent` call at every transition point
that was missing one: `content.admin.forward` / `content.admin.return`
(`admin-action`), `content.review.forward` / `content.review.return`
(`reviewer-action`), `content.approval.publish` / `.reject` / `.return`
(`approver-action`). The FR-4.7/FR-10.1 review-date propose/countersign
actions already wrote to `AuditEvent` in Phase 2
(`content.reviewDate.proposed` / `.countersigned`) — confirmed, not
re-built. `WorkflowEvent` and `AuditEvent` remain two distinct tables with
two distinct purposes, per the task's explicit instruction not to collapse
them: `WorkflowEvent` is still the canonical per-item transition history
(and the only thing `lib/kpi/turnaround.ts` reads), `AuditEvent` is the
cross-cutting security/administrative log the audit-log page/RACI filter
reads.

`lib/audit-retention.ts` documents (and gives a single chokepoint to guard)
the FR-12.1 retention policy: `assertEligibleForDeletion` throws for any
`AuditEvent` younger than 3 years, so a future purge job cannot accidentally
delete audit history early; `clampToSearchableWindow` enforces the "most
recent 180 days searchable online" half by clamping any caller-requested
date range, never silently expanding it past that window (the 3-year archive
beyond it is "retained", not "online-searchable" — the SRS's own
distinction). `worker/jobs/audit-retention.ts` is a new weekly BullMQ job
that only *reports* (logs) how many rows have crossed the 3-year mark —
**it never deletes anything**; archiving those rows to cold storage is an
explicit operational decision outside this app's scope, matching the task's
instruction to "guard against premature deletion," not implement deletion.

### FR-12.2 role-based (RACI) reporting view

**Important, documented assumption**: the SRS references an external
Inception Report RACI matrix not available in this build. `lib/raci.ts`
implements a reasonable, explicit stand-in (documented in that file's own
header comment) rather than a transcription of that external document:
Admin is Accountable for everything and sees every `AuditEvent` category;
Reviewer is Responsible only for the review stage and sees `CONTENT_REVIEW`
actions; Approver is Responsible only for the approval stage and the
FR-4.7/FR-10.1 review-date countersignature, and sees `CONTENT_APPROVAL` +
`REVIEW_SCHEDULE` actions; Member never reaches this view at all (not a
party to any administrative action). `categorizeAuditAction` maps every
actual `action` string already in use across this codebase (grep-verified
against every existing `recordAuditEvent` call site, not guessed) to one of
nine categories. `app/api/admin/audit-log/route.ts` (gated to
ADMIN/REVIEWER/APPROVER via a new `lib/rbac.ts` prefix entry ahead of the
general Admin-only `/admin` guard, the same pattern as the Phase 4
gallery-criteria/aida-criteria exceptions) applies
`clampToSearchableWindow` then `filterAuditEventsForRole`, and
`app/admin/audit-log/page.tsx` is the date-range search UI over it. **Known
simplification**: the role filter is applied in JS after a flat,
unfiltered-by-category DB page (`take: 100`), not pushed into the SQL
`WHERE` — meaning a Reviewer/Approver viewing a 100-row page of mostly
Admin-only events could see fewer than 100 rows even though more exist
further back; the honest fix is a category column precomputed at write time
or a `WHERE action ~ ...` clause, flagged here rather than silently
accepted as "good enough." Unit-tested in `tests/raci.test.ts` (category
mapping, per-role visibility, and list-filtering).

### FR-13.1 real public home page (replaces the Phase 1-4 placeholder stub)

`app/page.tsx` is now a real server component: the 4 open document-module
tiles, the 3 member-only tiles (Experts/Go-To-Discom-Partner/Tech-Gallery)
derived from `lib/member-only-gate.ts#MEMBER_ONLY_MODULE_PREFIXES` — the
exact same list `middleware.ts`/`lib/rbac.ts` already gate on, filtered
rather than hand-typed again, so the home page cannot silently drift from
the real access-control list — a central search box (`<form action="/search">`),
the FR-6.1/FR-13.1 Newly Added strip via `getNewlyAddedItems({loginType:null})`
(now itself FR-13.3-aware, see above), and Member Login / Register buttons
(shown only when not already logged in, resolved server-side via
`lib/session.ts#resolveSession` against the session cookie — the same check
`middleware.ts` does, just read-only here since this route is intentionally
outside `ROUTE_ROLE_GUARDS`). `app/about/page.tsx` and `app/contact/page.tsx`
are new, simple public pages (Contact is a plain mailto link, deliberately
not a web form, so it can never be mistaken for the "no submission function
to visitors" FR-13.10 boundary).

### FR-13.5 "show only openable items" filter

`app/api/search/route.ts` gained `?openableOnly=true`, which drops teaser
(`getPublicView` mode `'teaser'`) rows from the result set — meaningless
(and simply a no-op) for a logged-in viewer, who never receives a teaser row
in the first place. `app/search/page.tsx` exposes it as a checkbox.

### FR-13.6/FR-7.9/FR-8.5/FR-8.8 regression test, from the FR-13 angle

Phase 4 already proved (via `tests/member-only-gate.test.ts`) that the route
guard for Gallery/Experts/Go-To-Discom-Partner admits no anonymous caller.
This phase adds `tests/fr13-search-exclusion.test.ts`, specifically testing
the search/discovery angle the SRS's Section 8 acceptance criteria name:
`app/api/search/route.ts` now also carries an explicit, defense-in-depth SQL
exclusion (`"module" NOT IN (...)` for `EXPERTS`/`GO_TO_DISCOM_PARTNER`/
`TECH_GALLERY`) on top of the structural guarantee that those modules live
in different Prisma models the search query never touches — so a future
schema change that ever puts those modules' content onto `ContentItem`
cannot silently reopen this hole. The three module keys live in one place,
`lib/member-only-gate.ts#MEMBER_ONLY_CONTENT_MODULE_KEYS`, imported by both
the route and the test (never two independently-typed lists).

### FR-13.7 anonymous download rate limiting

`lib/anonymous-rate-limit.ts` — pure counting/window logic
(`countWithinWindow`/`evaluateAnonymousDownloadRateLimit`, unit-tested in
`tests/anonymous-rate-limit.test.ts` including the "reset" behaviour: a
download from over an hour ago no longer counts, so the window rolls forward
with no explicit reset step) plus a thin DB-backed wrapper
(`checkAnonymousDownloadRateLimit`) that reads this IP's `AnonymousDownloadLog`
rows from the last hour and the Admin-configured limit
(`SystemConfig['anonymous.downloadLimitPerHour']`, default 50, settable via
the new `app/api/admin/anonymous-rate-limit/route.ts` — no dedicated admin
page for it yet, same "API exists, no UI yet" gap Phase 1 recorded for the
sixth-device policy). Wired into `app/api/items/[id]/download/route.ts`:
once an anonymous caller's hourly count reaches the limit, the route demands
`?captchaToken=` and verifies it via the existing `lib/captcha.ts` (reused,
not reimplemented) before proceeding; a Member/privileged download is never
subject to this at all.

### FR-13.8 public-vs-Member activity split

Already-existing fields/tables carry this distinction end to end rather than
adding new ones: `SearchQueryLog.isAnonymous` (Phase 3) for searches;
`AuditEvent.actorId` null-vs-set for views (`content.view`, newly added this
phase in `app/api/items/[id]/route.ts`) and downloads (`content.download`,
Phase 3); `AnonymousDownloadLog` additionally records every anonymous
download for the FR-13.7 rate limit. An anonymous download still increments
`ContentItem.downloadCount` exactly like a Member's (no special-casing the
counter itself — only the *logging* is split), satisfying "anonymous
downloads count toward the item's download count." The FR-11.3 KPI
dashboard's usage table shows all three (searches/views/downloads) as
public-vs-Member columns.

### FR-13.9 sitemap, robots, noindex

`app/sitemap.ts` (Next.js App Router convention, `export const revalidate`
rather than `dynamic = 'force-dynamic'` since a sitemap has no request to be
dynamic *per*) lists only `ContentItem` rows with `state: 'PUBLISHED',
accessTier: 'PUBLIC'` — structurally unable to include a teaser/hidden
Restricted item or anything from the three member-only modules, same
reasoning as the search-route regression test above. `app/robots.ts`
disallows every logged-in/admin/member-only path. New thin `layout.tsx`
files under `app/admin`, `app/reviewer`, `app/approver`, `app/gallery`,
`app/experts`, `app/go-to-discom-partner` and `app/(member)` each export
`metadata.robots = { index: false, follow: false }` — Next.js's
`<meta name="robots">` equivalent — covering every logged-in area with one
line per area rather than per page. **Known gap**: `app/items/[id]/page.tsx`
is a `'use client'` component (inherited from Phase 3), so it cannot use
`generateMetadata` to dynamically mark a *teaser* page `noindex` while
leaving a full Public item page indexable — converting it to a server
component with per-item `generateMetadata` is the correct fix and is flagged
here rather than silently worked around; in practice a teaser page is never
linked from the sitemap or any crawlable anonymous listing (search itself is
also client-side and not indexed), so the practical exposure is low, but it
is not the same guarantee as an explicit `noindex` tag.

### FR-13.10 terms/privacy/disclaimer/cookie notice, and the "no visitor functions" check

`components/PublicFooter.tsx` (linked from `app/about`, `app/contact`,
`app/terms`, `app/privacy`) and `components/CookieNotice.tsx` (a dismissible
banner in the root layout, `localStorage`-backed per-viewer dismissal only,
wrapped in try/catch per this app's established browser-storage convention).
`app/terms/page.tsx` carries the disclaimer text (Gallery paid-placement
note, AIDA Endorsed is not a guarantee, attribution is never altered).
Confirmed, not newly built: content submission (`/submit`), feedback
(`/api/items/[id]/feedback`), and the Member digest opt-in (`/settings`) were
already behind real auth checks from Phases 1-3 (`middleware.ts`'s
`ROUTE_ROLE_GUARDS` for the pages, `requestIdentity`/session checks in the
API routes) — not merely hidden by CSS/conditional rendering — so no visitor
function needed to be newly gated this phase; this was verified by
inspection of each route handler rather than assumed.

### Explicitly stubbed / deferred (next engineer, please read)

- **No live Postgres/Redis in this sandbox** (same caveat as every prior
  phase) — `lib/kpi/aggregate.ts`, the audit-log route, the new search-route
  SQL, and the new worker job are real code verified by `tsc --noEmit` and
  `next build`, not exercised end-to-end.
- **FR-12.2's role filter is post-query, not pushed into SQL** (see above) —
  a documented, flagged simplification, not a silent gap.
- **No admin UI for the anonymous-download rate limit** — the API
  (`app/api/admin/anonymous-rate-limit`) and the `SystemConfig` key exist;
  no settings page wraps it yet, same kind of gap Phase 1 left for the
  sixth-device policy.
- **`app/items/[id]/page.tsx` cannot dynamically set `noindex` for a teaser**
  (still a client component) — see the FR-13.9 section above for why and the
  practical exposure.
- **No live end-to-end HTTP test** curling `/items/<restricted-no-teaser-id>`,
  a Gallery/Experts/Go-To-Discom-Partner URL, or a direct file/stream URL
  with no cookie and asserting the wire-level 403/404 — same honest gap every
  prior phase has recorded for its own routes in this sandbox. What *is*
  proven: `lib/visibility.ts#getPublicView` (the function every one of those
  routes calls) is unit-tested across the full matrix, and inspection of
  each route confirms it calls that function before returning anything.
- **The home page's Newly Added / module tiles are not visually polished**
  — functional against the real APIs, not a static mockup, same "wired
  correctly, smoke-testable once a DB is up" status every prior phase's UI
  carries.

### Security-boundary verification (FR-13.3/FR-13.6, Section 8 acceptance criteria)

Per the task's explicit instruction to be rigorous here:
- **No Restricted file/preview/download reachable by direct URL to an
  anonymous visitor, regardless of publicTeaser**: `lib/download-auth.ts#
  canDownloadOrStream` (Phase 3, unchanged) calls `canAccessRestrictedItem`,
  which returns `false` for any anonymous viewer on a `RESTRICTED` item
  unconditionally — it has no `publicTeaser` parameter at all, so a teaser
  item's file is exactly as unreachable as a hidden item's. Confirmed by
  inspection of `app/api/items/[id]/download/route.ts` and
  `.../stream/route.ts`, both still gated by this same function, and
  `tests/download-auth.test.ts` (Phase 3, still passing) already covers
  "refuses anonymous download of a Restricted item" unconditionally.
- **No Gallery/Experts/Go-To-Discom-Partner content visible to anonymous
  visitors anywhere**: the Phase 4 route-guard tests
  (`tests/member-only-gate.test.ts`) plus this phase's
  `tests/fr13-search-exclusion.test.ts` (the search/discovery angle) plus
  the sitemap's structural `ContentItem`-only query (this phase) together
  cover listing, detail, file/stream, search, and sitemap — the five
  surfaces the SRS's own Section 8 criterion names. No test exercises a live
  HTTP request (see the stubbed-items list above), but every code path that
  could serve this content has been traced and either structurally cannot
  reach these three models (search, sitemap) or is gated by the unit-tested
  `isMemberOnlyGateSatisfied`/`roleGuardForPath` (listing, detail,
  file/stream).

### Tests

`npm run test`: **184/184 passing** (the prior 145 plus 39 new —
`tests/kpi-turnaround.test.ts`, `tests/get-public-view.test.ts`,
`tests/public-teaser-gate.test.ts`, `tests/anonymous-rate-limit.test.ts`,
`tests/raci.test.ts`, `tests/fr13-search-exclusion.test.ts`). `npx tsc
--noEmit` is clean. `npx next build` completes successfully (same
pre-existing harmless `bullmq`/`@valkey/valkey-glide` optional-dependency
warning Phase 4 recorded, now also pulled in via the new
`worker/jobs/audit-retention.ts` import chain — still a warning, not an
error, zero build failures; the sitemap route's own "no DATABASE_URL" log
line at build time is the same documented, expected behaviour every other
DB-backed route in this app has during a `next build` with no live Postgres).
Every new GET route that reads Prisma/request state has `export const
dynamic = 'force-dynamic'`, except `app/sitemap.ts`/`app/robots.ts`, which
use the Next.js-native `export const revalidate` convention instead, per the
task's own instruction.
