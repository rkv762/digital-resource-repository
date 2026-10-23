# Administrator manual (SRS 5.8)

SRS 5.8 requires "an administrator manual covering taxonomy configuration,
account management and the KPI dashboard." This is that manual, written for
an ITPED Admin user with no developer support, per SRS 5.5's usability
requirement ("operable by non-technical ... Admin ... users without
developer support").

## 1. Signing in

Go to the portal's `/login` page and sign in with your Admin User ID and
password. As an Admin, you will always be asked for a one-time code emailed
to your registered address (FR-2.8 — multi-factor authentication is
mandatory for every Admin/Reviewer/Approver sign-in, with no opt-out).

## 2. Verifying a new Member registration

A Discom registers itself at `/register`. The request sits in your
verification queue at **Admin → Registrations** (`/admin/registrations`)
until you act on it:

1. Open the queue and check the submitting email's domain genuinely belongs
   to the Discom named (the System has already cross-checked it against
   your Recognised Discom list — see section 3 — and will have refused a
   domain that doesn't match before it even reaches this queue).
2. Click **Approve** to activate the login (the Discom is emailed
   automatically, FR-1.4) or **Reject** if something looks wrong.

## 3. Maintaining the Recognised Discom list (FR-1.6)

**Admin → Discoms** (`/admin/discoms`) is the master list of Discom names
and official email domains the registration check (section 2) matches
against. Add a new Discom here (name + domain) before it can self-register;
remove or correct an entry if a Discom's details change. The System
automatically refuses a second registration from a Discom that already
holds an active Member login — you do not need to check for duplicates
yourself.

## 4. Managing privileged accounts (FR-2.7)

**Admin → Accounts** (`/admin/accounts`) lets you create, deactivate and
reassign Admin, Reviewer and Approver accounts. Each is a named individual
— there are no shared privileged logins. When creating a Reviewer account,
you may nominate another Reviewer account as its **alternate** — this is
who the System automatically routes an item to if the primary Reviewer's
own Discom submitted it (FR-2.9's recusal rule). Every privileged account
you create requires MFA at every sign-in; there is no way to exempt one.

## 5. Taxonomy configuration (FR-3.10)

### Subcategories

**Admin → Subcategories** (`/admin/subcategories`) lets you add, rename and
retire (soft-delete — history on existing items is preserved) a
subcategory under any of the four document modules (Research Study
Reports, Best Practices, Case Studies, Training Material), without any
code change or redeployment. The twelve subcategories ITPED originally
supplied (Appendix A of the SRS) are seeded by `prisma/seed.ts`; add further
ones here as the taxonomy evolves.

### Functional Group "offered values" (a documented workaround — read this)

Functional Group (asset operations, network operations, system operations,
business operations, customer experience, cybersecurity) is a fixed list in
the System's underlying data model — adding a genuinely new seventh value
would require a code change by a developer, which SRS 3.10's own wording
anticipates could happen ("add, rename and retire ... through the user
interface") but which a fixed list cannot literally satisfy without a
database schema change. What you *can* do without any developer involvement
is narrow which of the six fixed values are currently **offered** on the
submission form — this is the practical equivalent of "retiring" one. Set
this at **Admin → Subcategories** (the same page also exposes the
Functional Group offered-values control) or directly via the
`/api/admin/functional-groups` endpoint if no dedicated screen is visible
yet in your deployment.

### File size limits (FR-3.5)

Also on the Subcategories/taxonomy admin page: the maximum file size per
format group (documents, images, media/e-learning) can be adjusted from the
SRS defaults (25MB/20MB/1GB) without a code change.

### Search synonyms (FR-5.4)

**Admin → Search Synonyms** (`/admin/search-synonyms`) lets you add
sector-specific synonym groups (e.g. "AT&C loss" <-> "aggregate technical
and commercial loss") so a search for either phrase finds the same content.
Add a new group any time a Member's search behaviour (see the KPI
dashboard's zero-result-query log, section 7) suggests a common phrase
isn't being recognised.

## 6. SystemConfig-backed policies with no dedicated screen yet

A few Admin-configurable policies exist as a `SystemConfig` database key
rather than a settings screen, because a dedicated UI for them was not yet
built (see `docs/implementation-status.md`'s Phase-by-phase notes). Until
that UI ships, an Admin who needs to change one of these must ask a
developer/DBA to run a one-line `prisma.systemConfig.upsert` — this section
exists precisely so that is not a blocking mystery for ITPED. In every
case, `value` is a JSON object.

| Policy | `SystemConfig.key` | Default | Example `value` |
| --- | --- | --- | --- |
| What happens on a Member's 6th concurrent device login (FR-2.3) | `session.sixthDevicePolicy` | `BLOCK` | `{"policy": "BLOCK"}` or `{"policy": "TERMINATE_OLDEST"}` |
| Anonymous download rate limit per hour per IP (FR-13.7) | `anonymous.downloadLimitPerHour` | 50 | `{"limitPerHour": 50}` |
| Gallery qualifying criteria guidance text shown to Admin at entry (FR-7.8) | `gallery.qualifyingCriteria` | (empty) | `{"criteria": "..."}` — plain guidance text, see `lib/system-config.ts` |
| AIDA Endorsed criteria guidance (FR-9.4) | `aida.endorsedCriteria` | (empty) | `{"criteria": "..."}` |
| Functional Group offered values (see section 5) | `content.offeredFunctionalGroups` | all six | `{"values": ["ASSET_OPERATIONS", ...]}` |
| Format-group file size limits (see section 5) | `content.fileLimits` | SRS defaults | `{"DOCUMENT": 25000000, "IMAGE": 20000000, "MEDIA": 1000000000}` |

Example (for a developer/DBA to run on ITPED's behalf until a UI exists):

```ts
await prisma.systemConfig.upsert({
  where: { key: 'session.sixthDevicePolicy' },
  update: { value: { policy: 'TERMINATE_OLDEST' } },
  create: { key: 'session.sixthDevicePolicy', value: { policy: 'TERMINATE_OLDEST' } },
});
```

## 7. The KPI dashboard (FR-11)

**Admin → KPI Dashboard** (`/admin/kpi-dashboard`) shows, in one place:

- **Launch KPIs**: total published items, active Member count.
- **Usage KPIs**, split public-vs-Member (FR-13.8): searches, views and
  downloads, each shown separately for anonymous visitors and logged-in
  Members.
- **Content-quality KPIs**: the useful/not-useful ratio from Member feedback
  (FR-6.7).
- **Turnaround-time KPIs** (FR-11.2): average Admin/Reviewer/Approver
  processing time per item, computed from the real workflow history.
- **Storage utilisation** against the SRS 6.1 Year-1 baseline, so you can
  see at a glance whether actual growth is tracking the planned baseline.
- **Impact KPIs you enter manually** — things the System cannot measure
  itself (SRS's own examples: time saved, reduction in duplicate queries).
  Use the plain entry form on the same page; these are shown alongside,
  never merged into, the computed numbers above.

Click **Export CSV** (FR-11.4) to download the full snapshot for a report
or board presentation.

## 8. The audit log and role-based reporting (FR-12)

**Admin → Audit Log** (`/admin/audit-log`) shows every logged action within
the most recent 180 days (the System retains the full history for at least
3 years, but only the most recent 180 days are searchable online here, per
FR-12.1's own two-tier rule — if you need something older, ask a developer
to query the archive directly). As Admin you see every category of action;
a Reviewer or Approver signed into the same screen sees only the actions
relevant to their own role (FR-12.2).

## 9. The ITPED-internal workspace (FR-2.6)

**Admin → Internal** (`/admin/internal`) is a private area for
AIDA/ITPED-internal working material that is never shown to any Member,
Reviewer, Approver or public visitor, and never goes through the public
content-review workflow. Use it for internal notes/drafts that are not
meant for publication at all.

## 10. Reviewing Gallery / Experts / Go-To Discom Partner submissions

**Known current gap** (see `docs/implementation-status.md`): there is no
dedicated queue *page* yet for Reviewer/Approver action on Gallery
listings, Expert profiles or Go-To Discom Partner work listings — unlike
`/admin/queue`, `/reviewer/queue` and `/approver/queue` for ordinary content
items. Until that queue UI is built, these three workflows are driven by
calling their `[id]/action` API endpoints directly (e.g. via a REST client
or a short internal script) — ask a developer to run this for you in the
interim, or request the queue-page follow-up be prioritised. The workflow
logic itself (forward/return/reject/publish, the financial-interest gate
for Gallery) is fully built and tested; only the point-and-click screen is
missing.
