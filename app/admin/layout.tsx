import type { Metadata } from 'next';

// FR-13.9: the Admin area is noindex — never crawlable, regardless of the
// gate that already keeps an anonymous/non-Admin request out entirely.
export const metadata: Metadata = { robots: { index: false, follow: false } };

// Grouped (not just one long flat list) so 14 destinations stay scannable:
// each group is visually separated by a divider, and every link renders as
// a proper pill (padding, rounded corners, hover state) instead of bare
// text — fixes a real reported issue (this nav rendered as unstyled text
// links wrapping awkwardly across the page).
const ADMIN_NAV_GROUPS: Array<{ label: string; links: Array<{ href: string; label: string }> }> = [
  {
    label: 'Workflow',
    links: [
      { href: '/admin/queue', label: 'Content queue' },
      { href: '/admin/review-schedule', label: 'Review schedule' },
    ],
  },
  {
    label: 'Accounts & registrations',
    links: [
      { href: '/admin/registrations', label: 'Registrations' },
      { href: '/admin/discoms', label: 'Recognised Discoms' },
      { href: '/admin/accounts', label: 'Accounts' },
    ],
  },
  {
    label: 'Taxonomy & config',
    links: [
      { href: '/admin/subcategories', label: 'Subcategories' },
      { href: '/admin/search-synonyms', label: 'Search synonyms' },
    ],
  },
  {
    label: 'Create new',
    links: [
      { href: '/admin/gallery/new', label: 'Gallery entry' },
      { href: '/admin/experts/new', label: 'Expert' },
      { href: '/admin/discom-work-listings/new', label: 'Discom work listing' },
      { href: '/admin/member-website-links', label: 'Member website links' },
    ],
  },
  {
    label: 'Reporting',
    links: [
      { href: '/admin/kpi-dashboard', label: 'KPI dashboard' },
      { href: '/admin/audit-log', label: 'Audit log' },
      { href: '/admin/internal', label: 'Internal workspace' },
    ],
  },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <nav
        aria-label="Admin sections"
        className="flex flex-wrap items-center gap-x-1 gap-y-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
      >
        {ADMIN_NAV_GROUPS.map((group, i) => (
          <div key={group.label} className="flex flex-wrap items-center gap-1">
            {i > 0 && <span className="mx-2 h-5 w-px bg-slate-300" aria-hidden />}
            {group.links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-white hover:text-brand-700 hover:shadow-sm"
              >
                {link.label}
              </a>
            ))}
          </div>
        ))}
      </nav>
      {children}
    </div>
  );
}
