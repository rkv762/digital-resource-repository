# Data portability and source-code escrow (SRS 5.6)

SRS 5.6: "The Developer shall provide data-portability and source-code
escrow provisions, both to mitigate the vendor lock-in risk identified in
Appendix D and to keep the planned migration to an in-house data centre
(Section 5.2) straightforward. The System shall be built with documented,
non-proprietary data formats and a standard technology stack that a
successor development team, or ITPED's own team after migration, could
reasonably take over."

## No proprietary portal product dependency (SRS 2.5)

SRS 2.5: "The System shall not depend on a named enterprise portal product;
a custom build following portal patterns (Section 2.1) is the expected
approach." This is confirmed true of the actual stack, not just a
stated intention:

| Layer | What this app uses | Proprietary alternative it deliberately avoids |
| --- | --- | --- |
| Application framework | Next.js (open-source, MIT) | A named enterprise CMS/portal product (Liferay, SharePoint, a vendor-specific low-code portal builder) |
| Database | PostgreSQL (open-source) | A proprietary/managed-only database with no standard export path |
| Object storage | Any S3-compatible store (MinIO self-hosted, or any cloud S3-compatible bucket — AWS S3, and most Indian cloud providers' own S3-compatible offerings) | A vendor-specific file/DAM product with a closed API |
| Job queue | BullMQ over Redis (both open-source) | A vendor-specific workflow/BPM engine |
| Malware scanning | ClamAV (open-source) | A proprietary SaaS-only scanning service with no self-hosted option |
| ORM/schema | Prisma, with the schema itself in `prisma/schema.prisma` as plain, readable text | A vendor-specific data-modelling tool whose schema only exists inside that tool |

Every one of these can be run on any Indian cloud provider (MeitY-empanelled
or otherwise), a Tier III data centre, or ITPED's own future in-house
data centre (SRS 2.4), with no code change — only environment variables
(`.env`, see `docs/deployment-runbook.md`) need to change.

## Data formats (SRS 5.6: "documented, non-proprietary data formats")

- **Structured data**: standard PostgreSQL tables, exportable at any time
  via `pg_dump` to plain SQL or `pg_dump --format=custom` — no proprietary
  binary format, no vendor lock to a specific Postgres provider's own
  snapshot format.
- **Files**: stored as plain objects in an S3-compatible bucket under their
  original MIME type (`ContentFile.mimeType`/`storageKey` in the schema) —
  no proprietary container/wrapper format. A bulk export is a plain
  `aws s3 sync` of the bucket (works identically against any S3-compatible
  provider — see `docker-compose.prod.yml`'s note on why production should
  point at a real managed bucket rather than self-hosted MinIO).
- **Schema itself**: `prisma/schema.prisma` is a single, human-readable text
  file that is the authoritative description of every table and
  relationship in the system — a successor team can read it directly
  without needing Prisma itself, since it also corresponds 1:1 to plain
  SQL `CREATE TABLE` statements (see `prisma/migrations/*/migration.sql`
  for the literal SQL).
- **Configuration**: `SystemConfig` (Admin-editable runtime settings),
  `Subcategory`, `SearchSynonym`, `RecognisedDiscom` are all plain database
  rows, not configuration baked into a proprietary tool's own project file.

## Bulk export procedure (for migration, not just backup)

This is distinct from the disaster-recovery backup/restore procedure in
`docs/deployment-runbook.md` (which is for recovering the SAME deployment
after data loss) — this is for actually MOVING the data to a new hosting
environment (e.g. the planned future migration to an ITPED in-house data
centre, SRS 2.4):

```bash
# 1. Full structured-data export (plain SQL, readable by any Postgres,
#    not tied to the source provider's own tooling)
pg_dump --format=plain "$DATABASE_URL" > drr-full-export-$(date +%F).sql

# 2. Full object-storage export (plain files, preserving their original
#    names/MIME types — not a proprietary archive format)
aws s3 sync "s3://${S3_BUCKET}" ./drr-files-export/ --endpoint-url "${S3_ENDPOINT:-}"

# 3. On the new environment: restore the SQL dump into a fresh Postgres,
#    sync the files into a fresh S3-compatible bucket, point the new
#    deployment's .env at both, and run `npx prisma migrate deploy` to
#    confirm the schema matches.
```

No step above requires contacting the original hosting provider for a
proprietary export tool or format — this is the concrete demonstration that
SRS 5.6's portability requirement is met in practice, not only in principle.

## Source-code escrow handover package (SRS 5.6, SRS 5.8)

At go-live, per SRS 5.8, the Developer hands over "source code in an
ITPED-owned repository, with build scripts and infrastructure
configuration, under the escrow arrangement in Section 5.6." A complete
handover package should contain:

1. **The full git repository**, transferred to (or already hosted in) an
   ITPED-owned GitHub/GitLab organisation or equivalent — full commit
   history, not a zip snapshot, so the governance/audit trail of the build
   itself (who changed what, when) is preserved, not just the final state.
2. **Every file already in this repository**, in particular:
   - `prisma/schema.prisma` + `prisma/migrations/` — the full, authoritative
     data model and its migration history.
   - `package.json`/`package-lock.json` — exact, reproducible dependency
     versions.
   - `Dockerfile` + `docker-compose.prod.yml` — the build and runtime
     configuration (SRS 5.8's own "build scripts and infrastructure
     configuration" wording).
   - `.env.example` — every environment variable the app needs, documented
     (the real `.env` with live secrets is handed over separately and
     securely, never committed to the repository itself).
   - Every file under `docs/` — this runbook, the admin manual, the user
     guides, the security checklist, the accessibility audit, the
     load-testing guide, and `docs/implementation-status.md`'s Go-Live
     Readiness section.
3. **All hosting and third-party account credentials**, transferred to
   ITPED's own credential custody (cloud provider console, CAPTCHA
   provider, SMTP relay) — see `docs/deployment-runbook.md` section 10.
   These are operational secrets, never committed to the source
   repository.
4. **The load-test report** (once actually run per
   `docs/load-testing.md`), the **security review/pen-test report** (once
   actually performed per `docs/security-review-checklist.md`), and the
   **restore-rehearsal record** (once actually performed per
   `docs/deployment-runbook.md` section 7) — these are generated documents
   this phase could not produce in this sandbox, but they belong in the
   same escrow package once they exist.

## What this means for the vendor lock-in risk (Appendix D)

Appendix D's risk register names "Vendor lock-in" with the mitigation
"Data-portability and source-code escrow provisions required of the
Developer ... also enabling the planned in-house data-centre migration."
The concrete answer this phase gives: every layer of this stack is
open-source or vendor-neutral (table above), every data format is plain and
exportable with standard tools (no proprietary export needed), and the
full source code plus build/infra configuration already lives in this
git repository in a form a successor team can read and operate without the
original Developer's continued involvement.
