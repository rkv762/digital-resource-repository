import type { Metadata } from 'next';
import './globals.css';
import CookieNotice from '@/components/CookieNotice';

export const metadata: Metadata = {
  title: 'Digital Resource Repository for DISCOMs',
  description: 'ITPED/AIDA portal for the Indian electricity distribution sector',
};

// Simple nav shell for this phase. The real home page, search, and module
// navigation are built in a later phase (see docs/implementation-status.md).
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="border-b border-slate-200 bg-white">
          <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
            <a href="/" className="font-semibold text-brand-700">
              Digital Resource Repository
            </a>
            <div className="flex gap-4 text-sm text-slate-600">
              <a href="/search">Search</a>
              <a href="/newly-added">Newly Added</a>
              <a href="/settings">My settings</a>
              <a href="/register">Member Registration</a>
              <a href="/login">Login</a>
            </div>
          </nav>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <CookieNotice />
      </body>
    </html>
  );
}
