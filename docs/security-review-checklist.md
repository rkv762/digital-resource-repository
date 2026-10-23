# Security review checklist — OWASP ASVS Level 2 (SRS 5.3)

SRS 5.3 requires: "A security review and penetration test shall be completed
before any restricted-tier or ITPED-internal content is hosted live," and
"the System shall be verified against the OWASP Top 10 and OWASP ASVS Level
2 as part of the security review, with all critical and high findings closed
before go-live."

**This checklist is not the penetration test.** A real ASVS Level 2
verification requires an independent reviewer with a running instance (live
Postgres/Redis/MinIO/ClamAV, a real HTTPS endpoint, real traffic) actively
probing it — none of which exists in this sandbox. What follows is this
phase's honest self-assessment against the ASVS categories most relevant to
this codebase, marked as one of:

- **Implemented** — real code exists and was inspected this phase.
- **Implemented, needs live verification** — the code exists but can only be
  proven correct by actually running it (e.g. against a live DB/scanner).
- **Requires external pen test** — no amount of code review substitutes for
  this; it must be done by a qualified third party against a live
  environment before go-live, per SRS 5.3's own requirement.
- **Infra/config, not app code** — the control is correctly the hosting
  provider's or ops team's responsibility, documented here so it is not
  silently missed at deployment.

## V1 — Architecture, Design and Threat Modelling

- **Implemented.** RBAC enforced at two independent layers for every
  guarded route: `middleware.ts` + `lib/rbac.ts#ROUTE_ROLE_GUARDS` (coarse,
  prefix-based, Edge-runtime) and an in-handler `requestIdentity`/
  `optionalIdentity` check in every route handler (fine-grained, e.g. "is
  this Member the owner of this draft"). See `docs/implementation-status.md`
  Phase 1/4/5 for the specific route-by-route trace.
- **Implemented.** Defaults to the most restrictive tier where
  classification is ambiguous (SRS 5.3's own wording): a `ContentItem` has
  no "unset" access tier — the Zod schema in `lib/validation.ts` requires an
  explicit `PUBLIC`/`RESTRICTED` choice at creation, and `publicTeaser`
  defaults to `UNSET`, which `lib/visibility.ts#getPublicView` treats as
  `'hidden'` (the safe default), never `'full'`.

## V2 — Authentication

- **Implemented.** Password policy (12 chars, letters+numbers+symbols,
  `lib/password-policy.ts`, unit-tested), bcrypt hashing (`lib/crypto.ts`),
  account lockout after 5 failed attempts for 15 minutes
  (`lib/lockout.ts`, unit-tested), idle session timeout after 30 minutes
  (`lib/session-policy.ts`, unit-tested, enforced in `lib/session.ts`).
- **Implemented.** MFA (email OTP + TOTP scaffold, `lib/mfa.ts`) required
  for every Admin/Reviewer/Approver sign-in (`app/api/auth/login/route.ts`).
  TOTP enrolment UI is a known, documented gap (see
  `docs/implementation-status.md` Phase 1) — the email-OTP path is the
  working end-to-end MFA flow today.
- **Implemented this phase.** General IP+account rate limiting on
  `/api/auth/login`, `/api/auth/register`, `/api/auth/reset-password/request`
  (`lib/rate-limit.ts`), on top of the pre-existing per-account lockout —
  closes the "many different account IDs from one IP" / registration-spam
  gap that lockout alone does not cover.
- **Implemented.** CAPTCHA (`lib/captcha.ts`) on registration and
  password-reset-request (FR-1.2). **Flagged, carried over from Phase 1:**
  CAPTCHA is a dev no-op whenever `CAPTCHA_SECRET_KEY` is unset. This is
  acceptable for this sandbox and must never be true in a deployed
  environment — tracked as an environment-configuration precondition, not
  an app-code gap, in the Go-Live Readiness section of
  `docs/implementation-status.md`.
- **Requires external pen test.** Session-fixation, credential-stuffing and
  timing-attack resistance of the login endpoint under real adversarial
  traffic.

## V3 — Session Management

- **Implemented.** Session cookies are `httpOnly`, `sameSite: 'lax'`, and
  `secure` in production (`app/api/auth/login/route.ts` and others).
  Concurrent-device limiting (up to 5, FR-2.3) and the sixth-device
  block/terminate-oldest policy are enforced server-side
  (`lib/session-policy.ts`, `lib/session.ts`).
- **Implemented, needs live verification.** Session revocation
  (`Session.revokedAt`) is checked on every `resolveSession` call
  (`lib/session.ts`), but has not been exercised against a live Postgres in
  this sandbox.

## V4 — Access Control

- See V1. Additionally: **Implemented.** `lib/visibility.ts` is the single
  chokepoint for field-level redaction (Functional Group, Access Tier,
  jurisdiction, owner/reviewer/approver assignment) and for the FR-13.2/13.3
  tri-state public view (`full`/`teaser`/`hidden`), unit-tested across the
  full access-tier × teaser-flag × viewer-type matrix
  (`tests/get-public-view.test.ts`, 14 cases) and (FR-7.9/FR-8.5/FR-8.8)
  the Gallery/Experts/Go-To-Discom-Partner member-only gate
  (`tests/member-only-gate.test.ts`).
- **Requires external pen test.** IDOR (insecure direct object reference)
  probing of every `[id]`-parameterised route with a forged/guessed id
  belonging to another organisation's draft, a different Discom's Gallery
  listing in progress, etc. — the ownership checks are implemented in each
  route handler (inspected this phase, consistent pattern throughout), but
  only a live adversarial test proves none was missed.

## V5 — Validation, Sanitization and Encoding

- **Implemented, confirmed this phase.** Every `app/api/**/route.ts` that
  parses a request body validates it with Zod before touching it (spot-
  checked by grepping every route for `req.json()`/`request.json()` calls
  with no `zod`/`.parse(`/`safeParse` nearby — zero routes found lacking
  validation). All Prisma access is parameterised (Prisma's query builder,
  no raw string-concatenated SQL) except the deliberate `$queryRaw` calls in
  `app/api/search/route.ts` for the `tsvector`/`ts_rank` full-text query,
  which use Prisma's tagged-template parameterisation (`Prisma.sql`/
  `$queryRaw` with interpolated values, never string concatenation) — safe
  against SQL injection by construction, not by convention.
- **Implemented.** File-type/extension consistency and format/size-limit
  validation before a file reaches the Admin queue (`lib/file-validation.ts`,
  FR-3.11/3.12, unit-tested).

## V7 — Error Handling and Logging

- **Implemented.** `lib/audit.ts#recordAuditEvent` logs every login event,
  content state transition and administrative action with actor, action,
  target, result, timestamp and (where available) session/IP
  (`AuditEvent`, FR-12.1). `lib/audit-retention.ts` guards against premature
  deletion (3-year minimum retention) and clamps the online-searchable
  window to 180 days (FR-12.1's own two-tier retention rule).
- **Implemented.** Error responses across the API consistently return a
  generic `{ error: 'code' }` shape with no stack trace or internal detail
  leaked to the client (spot-checked across the auth, content and gallery
  routes); failures are logged server-side via `console.error` with detail,
  client-side with only a safe message.

## V8/V9/V10 — Data Protection, Communications, Malicious Code

- **Implemented.** HTTPS is assumed/required at the infrastructure layer
  (SRS 2.4/4.4); this phase adds `Strict-Transport-Security` at the app
  layer (`next.config.mjs`) — see the HSTS note below.
- **Infra/config, not app code.** Encryption at rest for restricted-tier and
  internal content (SRS 5.3's explicit requirement) is a hosting/storage
  configuration concern, not something the application layer can enforce
  from inside Next.js/Prisma. **Required at deployment:**
  - **Postgres:** enable disk/volume encryption at the managed-Postgres or
    VM-volume level (e.g. an encrypted EBS/managed-disk volume, or the
    cloud provider's "encryption at rest" toggle for its managed Postgres
    offering). This is a provisioning-time setting, not a schema or
    connection-string change.
  - **S3/MinIO object storage:** enable server-side encryption (SSE) on the
    bucket (`S3_BUCKET` in `.env.example`) — for AWS S3, SSE-S3 or SSE-KMS;
    for MinIO, its own SSE configuration or an encrypted underlying volume.
    `lib/storage.ts`'s presigned-URL flow is encryption-agnostic (it never
    reads the plaintext bytes itself beyond the malware-scan/text-extract
    steps, which already happen in memory) — turning on bucket-level SSE
    requires zero application-code change, only a bucket-policy/console
    setting at the hosting provider.
  - This is tracked explicitly in `docs/deployment-runbook.md`'s pre-go-live
    checklist so it is not missed.
- **Implemented.** Malware scanning on every upload path, including the
  Gallery's own file routes added in Phase 4 (`app/api/gallery/[id]/files/
  complete/route.ts`, confirmed this phase to call `lib/malware-scan.ts`
  identically to `app/api/content/upload/complete/route.ts` — no gap found,
  no fix needed). Fails closed (`QUARANTINED`, never silently `CLEAN`) on
  any scanner/connection failure.
- **Implemented this phase.** HTTP security headers: CSP, X-Frame-Options,
  X-Content-Type-Options, Referrer-Policy, Permissions-Policy, HSTS — see
  `next.config.mjs`. **HSTS is only meaningful behind real HTTPS
  termination** — the header tells a browser "always use HTTPS for this
  origin for the next N seconds," which is a no-op/irrelevant instruction
  over a plain-HTTP response in local dev, and only becomes a real
  protection once a production TLS-terminating load balancer/reverse proxy
  (per `docs/deployment-runbook.md`) actually serves this app over HTTPS.
- **Requires external pen test.** Full OWASP Top 10 sweep (injection, XSS,
  SSRF, deserialization, etc.) against a live deployment — static review
  this phase found no raw HTML injection (`dangerouslySetInnerHTML` is not
  used anywhere in `app`/`components`), but only a live scan/pen test can
  close this ASVS category per SRS 5.3's own wording.

## Data residency and incident reporting (SRS 5.3, India-specific)

- **Infra/config, not app code.** "All data, including backups, shall be
  stored in India" and CERT-In incident-reporting/log-retention support are
  hosting and operational commitments, not something expressed in this
  codebase. `docs/deployment-runbook.md` names the India-hosting
  requirement explicitly for whoever provisions the production environment
  (S3_REGION/data-centre selection); CERT-In's 6-hour incident-reporting
  timeline is an operational runbook item, also covered there.

## Summary for go-live sign-off

| Category | Status |
| --- | --- |
| RBAC / access control (app layer) | Implemented, unit-tested |
| Password/session/lockout policy (FR-1.7) | Implemented, unit-tested |
| MFA for privileged logins (FR-2.8) | Implemented (email-OTP path); TOTP enrolment UI is a documented gap |
| CAPTCHA (FR-1.2) | Implemented; provider credential must be set before go-live |
| General auth rate limiting (this phase) | Implemented, unit-tested |
| Malware scanning (FR-3.11), all upload paths incl. Gallery | Implemented; needs live-ClamAV verification |
| Input validation (Zod on every API route) | Implemented, confirmed by inspection |
| Audit logging / retention (FR-12.1) | Implemented, unit-tested |
| HTTP security headers | Implemented this phase |
| Encryption at rest (restricted/internal content) | Infra/config — required at deployment, documented here |
| HTTPS / HSTS | App-layer header implemented; real effect depends on infra TLS termination |
| Full OWASP Top 10 / ASVS L2 sweep, IDOR probing | **Requires external penetration test before go-live** — not performed in this sandbox |
| India data residency / CERT-In reporting | Infra/operational — documented in the deployment runbook |

This table is the input to, not a replacement for, the Go-Live Readiness
section of `docs/implementation-status.md`, which cross-references every
SRS Section 8 acceptance criterion individually.
