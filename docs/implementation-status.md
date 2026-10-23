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
