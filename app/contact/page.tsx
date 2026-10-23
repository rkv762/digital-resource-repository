import type { Metadata } from 'next';
import PublicFooter from '@/components/PublicFooter';

// FR-13.1: a public Contact Us page, no login required. Deliberately a plain
// mailto/contact-details page, not a submission form — FR-13.10 says no
// submission/notification/rating function is offered to a visitor, and a
// generic "contact us" web form could blur into that; a mailto link cannot.
export const metadata: Metadata = {
  title: 'Contact Us — Digital Resource Repository',
  description: 'How to reach the Digital Resource Repository team.',
};

export default function ContactPage() {
  return (
    <div>
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Contact Us</h1>
        <p className="text-slate-700">
          For questions about the Digital Resource Repository, Discom registration, or to report an issue with a
          published item, write to{' '}
          <a href="mailto:repository@aida-itped.example" className="text-brand-700 underline">
            repository@aida-itped.example
          </a>
          .
        </p>
        <p className="text-slate-700">
          A registered Discom Member wanting to submit content should sign in and use the Submit Content screen
          rather than this page.
        </p>
      </div>
      <PublicFooter />
    </div>
  );
}
