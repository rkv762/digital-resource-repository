import type { Metadata } from 'next';
import PublicFooter from '@/components/PublicFooter';

// FR-13.10: privacy notice + cookie notice, linked from every public page.
export const metadata: Metadata = {
  title: 'Privacy Notice',
  description: 'Privacy and cookie notice for the Digital Resource Repository.',
};

export default function PrivacyPage() {
  return (
    <div>
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Privacy Notice</h1>
        <p className="text-slate-700">
          Member registration collects your Discom&apos;s official email domain and a chosen User ID; Admin,
          Reviewer and Approver accounts are named individuals with their own email address. We log sign-ins,
          content submissions and workflow actions for security and audit purposes (retained at least 3 years, per
          our audit retention policy).
        </p>
        <p className="text-slate-700">
          An anonymous visitor&apos;s searches, item views and downloads are logged by IP address only (never tied
          to a name), both to enforce a fair-use download rate limit and to measure public usage of the repository
          separately from Member usage.
        </p>
        <h2 className="font-semibold">Cookies</h2>
        <p className="text-slate-700">
          We use one essential cookie to keep you signed in and one to remember your device for the concurrent-
          session limit. We do not use third-party advertising or tracking cookies.
        </p>
        <h2 className="font-semibold">Expert profiles</h2>
        <p className="text-slate-700">
          A listed Expert&apos;s details are shown only for the fields they consented to display, and are removed
          within two working days of a withdrawal request (subject to a minimal audit-trail record).
        </p>
      </div>
      <PublicFooter />
    </div>
  );
}
