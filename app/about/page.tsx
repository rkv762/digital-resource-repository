import type { Metadata } from 'next';
import PublicFooter from '@/components/PublicFooter';

// FR-13.1: a public About page, no login required.
export const metadata: Metadata = {
  title: 'About — Digital Resource Repository',
  description: 'About the ITPED/AIDA Digital Resource Repository for DISCOMs.',
};

export default function AboutPage() {
  return (
    <div>
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">About the Digital Resource Repository</h1>
        <p className="text-slate-700">
          The Digital Resource Repository is a shared knowledge platform for India&apos;s electricity distribution
          sector (DISCOMs), built under the AIDA programme with technical support from ITPED. It brings together
          research &amp; study reports, best practices, case studies and training material in one place, alongside
          a directory of subject-matter Experts, a Go-To Discom Partner network, and a Technology Demonstration
          Gallery for vetted solution providers — the last three visible to registered Discom Members only.
        </p>
        <p className="text-slate-700">
          Content submitted to the repository passes through an Admin → Reviewer → Approver governance workflow
          before publication, so every published item has been checked for accuracy and relevance to the sector.
        </p>
      </div>
      <PublicFooter />
    </div>
  );
}
