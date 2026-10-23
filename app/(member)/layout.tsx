import type { Metadata } from 'next';

// FR-13.9: Member-only areas (submit, settings) are noindex.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
