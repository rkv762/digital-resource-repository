# Implementation status

Running, honest record of what's real vs. stubbed. Updated per phase; read
`prisma/schema.prisma` and `/tmp/claude-0/srs_full.md` (or wherever the SRS
lives in your checkout) as the sources of truth — this file just tracks
build state against FR ids.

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
