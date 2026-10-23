import type { Metadata } from 'next';

// FR-13.9: logged-in / member-only areas are marked noindex so search
// engines never index them (this directory sits behind lib/rbac.ts's
// member-only or privileged-only gate).
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
