# User guides — Member, Admin, Reviewer, Approver (SRS 5.8)

SRS 5.8 requires "user guides for the Member, Admin, Reviewer and Approver
roles." See `docs/admin-manual.md` for the deeper administrative reference
(taxonomy configuration, account management, KPI dashboard); this document
is the practical, how-to-use-it guide for all four roles.

## For Member users (a Discom's shared login)

### Registering your Discom

1. Go to `/register` and complete the form with your Discom's **official**
   email address, a desired User ID and a password (minimum 12 characters,
   mixing letters, numbers and symbols).
2. Your request is queued for Admin verification. You'll receive an email
   once your login is activated — this isn't instant, since a human at
   ITPED checks it first.
3. Only one Member login exists per Discom — if your Discom already has
   one, registering again will be rejected; ask whoever holds the existing
   login, or contact ITPED via `/contact`.

### Signing in, on up to 5 devices

Sign in at `/login` with your User ID and password. Your Discom's single
login can be active on up to 5 devices at once. If you try a 6th, you'll
either be blocked or have your oldest session signed out automatically,
depending on how ITPED has configured that policy — either way, you'll see
a clear message. You'll be signed out automatically after 30 minutes of
inactivity.

### Submitting content

1. Sign in, then go to **Submit Content** (`/submit`).
2. Choose the module (category), fill in the title, a brief 2-4 line
   summary, source organisation and year of original publication.
3. Choose a Functional Group from the list offered — this is shown to you
   and other logged-in users, but never to an anonymous visitor.
4. Choose whether this is a hosted file or an **External Link** (a URL to
   an authoritative external source) — either carries the same metadata and
   review process.
5. If uploading a file, pick it and watch the upload progress bar. Large
   files (over 100MB) upload in resumable chunks — if your connection drops
   partway through, you can retry without starting over.
6. Tick the rights declaration — you must confirm you hold the right to
   share the content, or that it is in the public domain, before you can
   submit.
7. Submit. Your item is now with Admin for review — you'll see its status
   change and receive an in-portal notification when it's returned,
   approved or rejected.

### Finding and viewing content

- Use the central search box (top of every page) to search the whole
  repository, or a module's own page for a search scoped to just that
  module.
- Within a module, items are sorted by date posted by default; switch to
  Most Viewed or Most Relevant (when you've searched) using the sort
  control.
- PDF and images open directly in your browser; MP4/MP3 stream in an
  embedded player without a full download first; Office documents show as
  an in-browser preview where available; SCORM training packages launch in
  an embedded player.
- Mark an item **Useful** or **Not useful** (with an optional comment,
  visible only to Admin/Reviewer/Approver) to help ITPED see what's
  actually valuable to Discoms.

### Notifications

By default you get one daily digest email listing everything newly
published. Go to **Settings** (`/settings`) to switch to an email per item
instead, or to add a second notification email address for your Discom.

### Experts, Go-To Discom Partner, Technology Gallery

These three modules require you to be signed in — a visitor who isn't
logged in only sees the tile on the home page with a prompt to log in.
Once signed in:

- **Experts**: browse the List of Experts, filterable by organisation, to
  find a Discom's recommended contact for a given area of expertise.
- **Go-To Discom Partner**: see which Discoms are undertaking research,
  pilots or deployments in a particular field, plus direct website links
  to every member Discom and organisation.
- **Technology Demonstration Gallery**: browse vetted technology-provider
  listings, each clearly labelled as a paid placement, with the provider's
  own claims visually separated from independently evidenced
  field-deployment facts.

## For Admin users

See `docs/admin-manual.md` for the full reference. In brief, your workflow
for a submitted item is:

1. It arrives in your queue (`/admin/queue`) as soon as a Member submits it
   (or you create one directly on ITPED's own behalf).
2. Review and, if needed, edit it — your edits never change who the item is
   attributed to (the Source Organisation stays as originally submitted).
3. **Forward** it to the Reviewer, or **Return** it to the submitter with a
   note if something's missing.

## For Reviewer users

1. Items Admin has forwarded appear in your queue (`/reviewer/queue`). You
   have the same edit rights as Admin over content and tags.
2. For a Restricted item, you must set the **public teaser** flag (Yes/No)
   before you can forward it — this decides whether a non-member visitor
   sees a locked teaser of the item or nothing at all. There's no default;
   you must choose.
3. You may optionally flag an item as an **AIDA Endorsed candidate** — this
   is just a signal to the Approver, who makes the final call independently.
4. **Forward** to the Approver, or **Return** with written suggestions (to
   Admin or the original submitter).
5. If an item was submitted by your own Discom, the System automatically
   routes it to your nominated alternate Reviewer instead — you'll simply
   never see it in your queue, and the recusal is recorded automatically.

## For Approver users

1. Items the Reviewer has forwarded appear in your queue
   (`/approver/queue`). You're the only role that can finalise a decision.
2. **Approve and publish** — optionally applying the **AIDA Endorsed**
   designation (entirely your own call, independent of any Reviewer
   candidate flag). Approving publishes the item immediately with its
   standard attribution.
3. **Reject** the item outright, or **Return** it to the Reviewer with
   further suggestions.
4. You are also the only role who can **countersign** a scheduled
   next-review date Admin has proposed or changed — it has no effect until
   you do.
5. When a published item's review date comes due, it appears in the
   reassessment queue (`/admin/review-schedule`) for you (and
   Admin/Reviewer) to either retain it as current (setting a fresh,
   countersignature-pending review date) or route it back into the review
   workflow for an update.

## For everyone: Gallery/Experts/Go-To Discom Partner review (current gap)

As noted in `docs/admin-manual.md`, there is no dedicated point-and-click
queue page yet for Reviewer/Approver action on Gallery listings, Expert
profiles or Discom work listings — this is called out plainly so no one
assumes it's simply hidden somewhere. Ask your Admin/developer contact for
the interim process until that screen is built.
