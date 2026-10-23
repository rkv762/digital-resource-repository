# Accessibility audit — WCAG 2.1 Level AA (SRS 5.5)

SRS 5.5 requires: "The interface shall conform to WCAG 2.1 Level AA, verified
by an accessibility audit before go-live." This document is the honest
record of what was checked and fixed in this sandbox phase, and draws a hard
line around what was **not** done here because it genuinely cannot be done
without real assistive technology and a human tester.

## What this phase did

A manual code-level pass over the components/pages the task named as
highest-traffic and most representative: `components/ContentItemCard.tsx`,
`components/AidaEndorsedBadge.tsx`, `components/MediaPlayer.tsx`,
`components/ScormPlayer.tsx`, `components/CookieNotice.tsx`,
`components/PublicFooter.tsx`, `app/layout.tsx`, `app/page.tsx`,
`app/(member)/submit/page.tsx`, `app/(public)/login/page.tsx`,
`app/(public)/register/page.tsx`.

### Fixed

- **2.4.1 Bypass Blocks — skip link.** `app/layout.tsx` had no way for a
  keyboard or screen-reader user to skip the repeated header nav. Added a
  `sr-only`-until-focused "Skip to main content" link as the very first
  focusable element, targeting a new `id="main-content"` on `<main>`.
- **1.3.1 Info and Relationships / 4.1.2 Name, Role, Value — unlabelled
  form controls.** `app/(member)/submit/page.tsx` had several `<label>`
  elements that were visually adjacent to their control but not
  programmatically associated with it (no `htmlFor`/`id` pair, no wrapping):
  the Category/module select, Functional Group select, Title, Summary,
  Source organisation, Year, Access Tier select, the Jurisdiction field
  (placeholder-only, no label at all), the External URL field and the file
  input. A screen reader announces a bare `<input>` with no accessible name
  in that state — this is a genuine WCAG failure, not a style nit. All ten
  now have a real `htmlFor`/`id` pair (the two that are visually
  self-evident, External URL and the file input, got a visually-hidden
  `sr-only` label rather than a redundant visible one).
  `app/page.tsx`'s home search box had the same gap (placeholder only) and
  got the same fix.
- **4.1.3 Status Messages.** Form outcome messages on the login, register
  and submit pages were plain `<p>` tags a screen reader would never
  announce unless the user happened to have focus nearby. Error messages
  now use `role="alert"`; transient status/progress messages use
  `role="status" aria-live="polite"`. The submit page's upload progress bar
  now also exposes `role="progressbar"` with `aria-valuenow/min/max`.
- **1.4.3 Contrast (Minimum).** `text-red-600` (`#dc2626`) on a white
  background is ~4.0:1, under the 4.5:1 AA threshold for normal text.
  Every error-message use of it across the app (login, register,
  reset-password/confirm, admin discoms, admin accounts) was changed to
  `text-red-700` (`#b91c1c`, ~5.9:1 on white), which passes.
- **Keyboard focus visibility.** Confirmed by `grep -rn "outline-none"` across
  `app`/`components`/`lib`: zero matches. No component in this codebase
  suppresses the browser's default focus ring, so every interactive element
  (links, buttons, form controls) keeps a visible focus indicator under
  keyboard navigation — this needed no fix, only confirming it was true.
- **Semantic structure already correct, confirmed by inspection, not
  rebuilt:** `components/ContentItemCard.tsx` uses a real `<dl>`/`<dt>`/`<dd>`
  for its metadata pairs, not divs with CSS pretending to be a list.
  `components/MediaPlayer.tsx`'s `<img>` carries a real `alt={originalName}`
  (not empty/decorative) and its PDF/Office-preview `<iframe>` carries a
  `title`. `components/AidaEndorsedBadge.tsx`'s info glyph is `aria-hidden`
  with the disclaimer text itself forming the button's accessible name, and
  its expand/collapse state is exposed via `aria-expanded`. `html lang="en"`
  was already set in `app/layout.tsx`. `app/(public)/login/page.tsx` and
  `app/(public)/register/page.tsx`'s other form fields were already
  correctly label-wrapped (`<label>...<input/></label>`) — only the MFA
  one-time-code input lacked a label, now fixed with a proper `htmlFor`
  pair plus `inputMode="numeric"`/`autoComplete="one-time-code"`.

### Colour palette used, documented for future additions

This app's interactive/text colour pairs, chosen to clear AA 4.5:1 for
normal text and 3:1 for large text/UI components wherever they appear
against this app's two background colours (`#ffffff` white and `#f8fafc`
slate-50):

| Role | Tailwind class | Hex | On white | Passes AA? |
| --- | --- | --- | --- | --- |
| Primary heading/body text | `text-slate-900` | `#0f172a` | ~17.9:1 | Yes |
| Secondary/meta text | `text-slate-600` | `#475569` | ~7.1:1 | Yes |
| Muted/meta text (smallest, e.g. download counts) | `text-slate-500` | `#64748b` | ~4.6:1 | Yes (borderline — kept for small metadata text only, never body copy) |
| Brand link/button | `text-brand-700` / `bg-brand-700` | `#1e40af` | ~8.6:1 | Yes |
| Error text | `text-red-700` | `#b91c1c` | ~5.9:1 | Yes |
| Success text | `text-green-800` on `bg-green-50` | `#166534` on `#f0fdf4` | ~7.7:1 | Yes |

A future component should pick from this table rather than introducing a new
colour pair without checking its contrast ratio.

## What this phase explicitly did NOT do, and why

This was a **code-level review**, not an accessibility audit in the sense
SRS 5.5 means. The following require a human using real assistive
technology and cannot be substituted by static code inspection in this
sandbox:

- **Screen reader walkthrough** (NVDA/JAWS on Windows, VoiceOver on
  macOS/iOS, TalkBack on Android) of the full registration → submission →
  review → approval flow, and of the public visitor flow, confirming
  announcements actually make sense in practice, not just that the right
  ARIA attributes are present in the markup.
- **Keyboard-only walkthrough** of every interactive flow (including the
  SCORM player's own internal controls, which are rendered by whatever SCO
  content is loaded into it and are outside this app's control) confirming
  a logical tab order and that nothing is a keyboard trap.
- **Automated tooling run against a live, rendered app** (axe-core,
  Lighthouse, WAVE) — this sandbox has no running dev server with a live
  Postgres to render real data-driven pages against (every DB-backed page
  fails closed with an honest error here, per `docs/implementation-status.md`),
  so an automated scan here would only ever see empty/error states, not the
  real content-bearing pages a go-live audit needs to cover.
- **Colour contrast measured with a real contrast-checking tool** against
  rendered pixels — the ratios in the table above are computed from the
  documented hex values, which is the correct and sufficient check for a
  fixed Tailwind palette with no images-of-text, but is not a substitute for
  a tool-verified audit across every page.
- **Video/SCORM caption and audio-description review** for Gallery
  demonstration videos and Training Material — content-dependent, cannot be
  assessed against placeholder/no content in this sandbox.

**This is recorded here as a required pre-go-live external activity**, per
the task's own framing and SRS Section 8's acceptance criterion ("A WCAG 2.1
Level AA accessibility audit is passed ... before go-live"). See the
Go-Live Readiness section of `docs/implementation-status.md` for this item's
status alongside every other SRS Section 8 criterion.
