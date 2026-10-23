import type { Metadata } from 'next';

// FR-13.9: the Admin area is noindex — never crawlable, regardless of the
// gate that already keeps an anonymous/non-Admin request out entirely.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <nav className="flex gap-4 border-b border-slate-200 pb-2 text-sm">
        <a href="/admin/registrations">Registrations</a>
        <a href="/admin/discoms">Recognised Discoms</a>
        <a href="/admin/accounts">Accounts</a>
        <a href="/admin/queue">Content queue</a>
        <a href="/admin/review-schedule">Review schedule</a>
        <a href="/admin/subcategories">Subcategories</a>
        <a href="/admin/search-synonyms">Search synonyms</a>
        <a href="/admin/gallery/new">New Gallery entry</a>
        <a href="/admin/experts/new">New Expert</a>
        <a href="/admin/discom-work-listings/new">New Discom work listing</a>
        <a href="/admin/member-website-links">Member website links</a>
        <a href="/admin/kpi-dashboard">KPI dashboard</a>
        <a href="/admin/audit-log">Audit log</a>
        <a href="/admin/internal">Internal workspace</a>
      </nav>
      {children}
    </div>
  );
}
