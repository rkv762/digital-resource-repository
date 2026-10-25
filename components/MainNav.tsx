import Image from 'next/image';
import { getCurrentUser } from '@/lib/current-user';
import LogoutButton from './LogoutButton';

// FR-2.1/4.1: role-specific links shown only to the login type that can
// actually use them (a Member sees "Submit content", not an Admin queue
// link, etc.) — middleware.ts is the real enforcement; this is just honest
// navigation so a signed-in user can tell they're signed in and reach the
// pages their role unlocks, including logging out.
const ROLE_LINKS: Record<string, { href: string; label: string }[]> = {
  MEMBER: [
    { href: '/submit', label: 'Submit content' },
    { href: '/experts', label: 'Experts' },
    { href: '/go-to-discom-partner', label: 'Go-To Discom Partner' },
    { href: '/gallery', label: 'Technology Gallery' },
  ],
  ADMIN: [
    { href: '/admin/queue', label: 'Admin queue' },
    { href: '/admin/accounts', label: 'Accounts' },
    { href: '/admin/kpi-dashboard', label: 'KPI dashboard' },
    { href: '/admin/audit-log', label: 'Audit log' },
  ],
  REVIEWER: [{ href: '/reviewer/queue', label: 'Reviewer queue' }],
  APPROVER: [{ href: '/approver/queue', label: 'Approver queue' }],
};

export default async function MainNav() {
  const user = await getCurrentUser();
  const roleLinks = user ? ROLE_LINKS[user.loginType] ?? [] : [];

  return (
    <header className="border-b border-slate-200 bg-white">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3" aria-label="Main">
        <a href="/" className="flex items-center gap-2 font-semibold text-brand-700">
          <Image src="/aida-logo.png" alt="AIDA — All India Discoms Association" width={139} height={62} className="h-9 w-auto" priority />
          Digital Resource Repository
        </a>
        <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600">
          <a href="/search">Search</a>
          <a href="/newly-added">Newly Added</a>
          {roleLinks.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
          {user ? (
            <>
              <a href="/settings">My settings</a>
              <span className="text-slate-400" aria-hidden>
                |
              </span>
              <span>
                Signed in as <strong>{user.loginType}</strong>
              </span>
              <LogoutButton />
            </>
          ) : (
            <>
              <a href="/register">Member Registration</a>
              <a href="/login">Login</a>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
