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
        {/* SRS 5.5 (WCAG 2.1 AA, 2.4.1 Bypass Blocks): a keyboard-focusable
            skip link, visually hidden until focused, so a keyboard/
            screen-reader user can jump past the repeated header nav on every
            page straight to the page's own content. */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-brand-700 focus:px-4 focus:py-2 focus:text-white"
        >
          Skip to main content
        </a>
        <header className="border-b border-slate-200 bg-white">
          <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3" aria-label="Main">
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
        <main id="main-content" className="mx-auto max-w-6xl px-4 py-8">
          {children}
        </main>
        <CookieNotice />
      </body>
    </html>
  );
}
