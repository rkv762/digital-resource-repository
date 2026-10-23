import { describe, expect, it } from 'vitest';
import {
  hasPermission,
  requireAnyRole,
  requireRole,
  roleGuardForPath,
} from '../lib/rbac';

describe('rbac permission matrix (FR-2.1, FR-2.4, FR-2.6)', () => {
  it('gives Admin and Reviewer equivalent content edit rights (FR-2.4)', () => {
    expect(hasPermission('ADMIN', 'content.edit')).toBe(true);
    expect(hasPermission('REVIEWER', 'content.edit')).toBe(true);
  });

  it('reserves finalize/AIDA-endorse/countersign to Approver only (FR-2.4)', () => {
    for (const permission of [
      'content.finalizeApproval',
      'content.applyAidaEndorsed',
      'content.countersignReviewDate',
    ] as const) {
      expect(hasPermission('APPROVER', permission)).toBe(true);
      expect(hasPermission('ADMIN', permission)).toBe(false);
      expect(hasPermission('REVIEWER', permission)).toBe(false);
      expect(hasPermission('MEMBER', permission)).toBe(false);
    }
  });

  it('only lets Member submit content', () => {
    expect(hasPermission('MEMBER', 'content.submit')).toBe(true);
    expect(hasPermission('ADMIN', 'content.submit')).toBe(false);
  });

  it('reserves the internal workspace permission to Admin (FR-2.6)', () => {
    expect(hasPermission('ADMIN', 'admin.internalWorkspace')).toBe(true);
    expect(hasPermission('REVIEWER', 'admin.internalWorkspace')).toBe(false);
    expect(hasPermission('APPROVER', 'admin.internalWorkspace')).toBe(false);
    expect(hasPermission('MEMBER', 'admin.internalWorkspace')).toBe(false);
  });

  it('requireRole/requireAnyRole accept a single role or a list', () => {
    expect(requireRole('ADMIN', 'ADMIN')).toBe(true);
    expect(requireRole('ADMIN', ['REVIEWER', 'ADMIN'])).toBe(true);
    expect(requireAnyRole('MEMBER', ['ADMIN', 'APPROVER'])).toBe(false);
  });

  describe('route guards', () => {
    it('guards /admin/internal to Admin only, distinct from /admin (FR-2.6)', () => {
      const guard = roleGuardForPath('/admin/internal/notes');
      expect(guard?.allowed).toEqual(['ADMIN']);
    });

    it('guards /admin to Admin only', () => {
      expect(roleGuardForPath('/admin/accounts')?.allowed).toEqual(['ADMIN']);
    });

    it('guards /reviewer to Reviewer and Admin', () => {
      expect(roleGuardForPath('/reviewer/queue')?.allowed).toEqual(['REVIEWER', 'ADMIN']);
    });

    it('guards /approver to Approver only', () => {
      expect(roleGuardForPath('/approver/queue')?.allowed).toEqual(['APPROVER']);
    });

    it('does not guard unrelated public paths', () => {
      expect(roleGuardForPath('/register')).toBeUndefined();
    });

    // Regression test: middleware.ts strips a leading '/api' off the
    // pathname before calling roleGuardForPath, so that e.g. '/admin' alone
    // covers both '/admin/...' pages and '/api/admin/...' routes. A guard
    // entry written WITH an explicit '/api/' prefix (as '/api/content' once
    // was here) can therefore never match anything, and there was no bare
    // '/content' entry to catch '/api/content' once stripped — every
    // request to it silently fell through middleware with no identity
    // headers set, and the route then rejected it as unauthenticated. See
    // the '/content' entry's comment in lib/rbac.ts for the full story.
    it('guards every /content API subpath via the bare /content entry (regression: the former /api/content entry was unreachable)', () => {
      for (const apiPath of ['/api/content', '/api/content/upload/presign', '/api/content/abc123/submit', '/api/content/queue']) {
        const guardPath = apiPath.slice('/api'.length);
        const guard = roleGuardForPath(guardPath);
        expect(guard, `expected a guard covering ${apiPath} (resolved to ${guardPath})`).toBeDefined();
        expect(guard!.allowed.sort()).toEqual(['ADMIN', 'APPROVER', 'MEMBER', 'REVIEWER'].sort());
      }
    });
  });
});
