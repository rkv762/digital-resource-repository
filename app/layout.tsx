import type { Metadata } from 'next';
import { Poppins } from 'next/font/google';
import './globals.css';
import CookieNotice from '@/components/CookieNotice';
import MainNav from '@/components/MainNav';

// aida-india.org's body font (confirmed via computed styles). next/font
// self-hosts the font files at build time under this app's own origin, so
// this needs no CSP font-src change and no runtime request to Google.
const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-poppins',
});

export const metadata: Metadata = {
  title: 'Digital Resource Repository for DISCOMs',
  description: 'ITPED/AIDA portal for the Indian electricity distribution sector',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={poppins.variable}>
      <body className="font-sans">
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
