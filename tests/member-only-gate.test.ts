import { describe, expect, it } from 'vitest';
import { isMemberOnlyGateSatisfied } from '../lib/member-only-gate';
import { roleGuardForPath } from '../lib/rbac';

// FR-7.9/FR-8.5/FR-8.8/FR-13.6: no listing, detail, file/stream, search
// result, count or sitemap entry from the Tech Gallery, Experts or Go-To
// Discom Partner modules may ever be reachable by an anonymous visitor —
// not even by guessing a direct URL. This is the pure-logic test of the
// shared gate (lib/member-only-gate.ts) plus the actual route-guard table
// middleware.ts enforces (lib/rbac.ts#ROUTE_ROLE_GUARDS), covering each of
// the six acceptance-criteria routes named in the task brief: gallery
// listing, gallery detail, gallery file/stream, experts list, expert
// detail, go-to-discom-partner — every one of these URL shapes falls under
// one of the prefixes asserted below.
describe('member-only gate (FR-7.9, FR-8.5, FR-8.8, FR-13.6)', () => {
  it('denies a fully anonymous identity (no session at all)', () => {
    expect(isMemberOnlyGateSatisfied(null)).toBe(false);
  });

  it('allows any authenticated login type — Member and every privileged role', () => {
    expect(isMemberOnlyGateSatisfied({ loginType: 'MEMBER' })).toBe(true);
    expect(isMemberOnlyGateSatisfied({ loginType: 'ADMIN' })).toBe(true);
    expect(isMemberOnlyGateSatisfied({ loginType: 'REVIEWER' })).toBe(true);
    expect(isMemberOnlyGateSatisfied({ loginType: 'APPROVER' })).toBe(true);
  });

  const anonymousMustBeDenied: Array<{ label: string; path: string }> = [
    { label: 'gallery listing page', path: '/gallery' },
    { label: 'gallery detail page', path: '/gallery/abc123' },
    { label: 'gallery file/stream API route', path: '/api/gallery/abc123/files/file1' },
    { label: 'experts list page', path: '/experts' },
    { label: 'expert detail API route', path: '/api/experts/abc123' },
    { label: 'go-to-discom-partner page', path: '/go-to-discom-partner' },
  ];

  it.each(anonymousMustBeDenied)('middleware.ts/lib/rbac.ts gates $label ($path) against anonymous access', ({ path }) => {
    // Mirrors middleware.ts's own prefix-stripping for API routes.
    const guardPath = path.startsWith('/api/') ? path.slice('/api'.length) : path;
    const guard = roleGuardForPath(guardPath);
    expect(guard, `expected a ROUTE_ROLE_GUARDS entry to cover ${guardPath}`).toBeDefined();
    // An anonymous visitor has no LoginType at all, so it can never be a
    // member of `guard.allowed` (which only ever lists real LoginType values).
    expect(guard!.allowed.length).toBeGreaterThan(0);
  });

  it('every member-only module prefix requires every login type (the gate is "any login", not role-specific)', () => {
    // Resolved via the same '/api'-stripping middleware.ts applies (see the
    // it.each block above) — NOT by looking for a literal '/api/gallery'
    // entry in the array, which middleware.ts's stripping makes unreachable
    // by construction (this exact mistake — an unreachable literal '/api/...'
    // entry standing in for the one that's actually needed — was a real bug
    // for '/content', which had no bare '/content' entry at all; see
    // lib/rbac.ts's comment on the '/content' entry).
    for (const path of ['/gallery', '/experts', '/go-to-discom-partner', '/api/gallery', '/api/experts', '/api/go-to-discom-partner']) {
      const guardPath = path.startsWith('/api/') ? path.slice('/api'.length) : path;
      const guard = roleGuardForPath(guardPath);
      expect(guard, `missing ROUTE_ROLE_GUARDS entry covering ${path} (resolved to ${guardPath})`).toBeDefined();
      expect(guard!.allowed.sort()).toEqual(['ADMIN', 'APPROVER', 'MEMBER', 'REVIEWER'].sort());
    }
  });
});
