import type { Metadata } from 'next';
import './globals.css';
import CookieNotice from '@/components/CookieNotice';
import MainNav from '@/components/MainNav';

export const metadata: Metadata = {
  title: 'Digital Resource Repository for DISCOMs',
  description: 'ITPED/AIDA portal for the Indian electricity distribution sector',
};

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
        <MainNav />
        <main id="main-content" className="mx-auto max-w-6xl px-4 py-8">
          {children}
        </main>
        <CookieNotice />
      </body>
    </html>
  );
}
