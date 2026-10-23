import type { Metadata } from 'next';
import PublicFooter from '@/components/PublicFooter';

// FR-13.10: terms of use, disclaimer and privacy notice on every public page
// — this is the Terms of Use / disclaimer page itself, linked from
// components/PublicFooter.tsx on every public page.
export const metadata: Metadata = {
  title: 'Terms of Use',
  description: 'Terms of use and disclaimer for the Digital Resource Repository.',
};

export default function TermsPage() {
  return (
    <div>
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Terms of Use</h1>
        <p className="text-slate-700">
          Content on this repository is provided for informational purposes to support the Indian electricity
          distribution sector. Each item is attributed to the organisation that submitted it, and that attribution
          is never altered by Admin/Reviewer/Approver edits.
        </p>
        <h2 className="font-semibold">Disclaimer</h2>
        <p className="text-slate-700">
          Publication on this repository (including any &quot;AIDA Endorsed&quot; designation) reflects that the
          content passed the Admin → Reviewer → Approver governance workflow; it is not a guarantee of fitness for
          any particular purpose, and ITPED/AIDA accept no liability for decisions made on the basis of this
          content. Technology Demonstration Gallery listings are paid placements by the provider and are labelled
          as such — a listing is not an endorsement of the solution.
        </p>
        <h2 className="font-semibold">Use of downloaded material</h2>
        <p className="text-slate-700">
          Material is made available for the use of the electricity distribution sector; redistribution should
          retain the original source attribution shown on the item page.
        </p>
      </div>
      <PublicFooter />
    </div>
  );
}
