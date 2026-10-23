import type { LoginType } from '@prisma/client';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { optionalIdentity } from './optional-identity';

// FR-7.9/FR-8.5/FR-8.8/FR-13.6: the single shared "member or privileged login
// only" gate for the Tech Gallery, Experts and Go-To Discom Partner modules.
// No listing, detail, file/stream, search result, count or sitemap entry
// from these three modules may ever be reachable by an anonymous visitor —
// not even by guessing a direct URL.
//
// Primary enforcement is middleware.ts + lib/rbac.ts#ROUTE_ROLE_GUARDS (the
// `/gallery`, `/experts`, `/go-to-discom-partner` and matching `/api/*`
// prefixes), exactly like every other role-gated prefix in this codebase —
// deliberately NOT a bespoke mechanism. This module exists for:
//  1. Defense in depth inside route handlers themselves, in case a handler
//     is ever reached a way middleware didn't anticipate (e.g. a future
//     rewrite/catch-all route, or a server component that doesn't sit under
//     the middleware matcher).
//  2. A single place to unit-test the "is this viewer entitled at all" rule
//     independent of having a live Next.js server + DB running (this
//     sandbox has neither — see docs/implementation-status.md), matching
//     how lib/download-auth.ts and lib/visibility.ts are tested in prior
//     phases.
export function isMemberOnlyGateSatisfied(identity: { loginType: LoginType } | null): boolean {
  // Any authenticated login type (Member or privileged) satisfies the gate;
  // only a fully anonymous visitor (no session at all) is excluded. This is
  // intentionally identical to lib/rbac.ts's allowed-list for these
  // prefixes, so the two can never silently diverge.
  return identity !== null;
}

/** Route-handler helper: resolves the session and returns a 403 response if
 * the viewer is anonymous, or null if the gate is satisfied (caller proceeds). */
export async function requireMemberOrPrivileged(req: NextRequest) {
  const identity = await optionalIdentity(req);
  if (!isMemberOnlyGateSatisfied(identity)) {
    return { identity: null, denied: NextResponse.json({ error: 'member-login-required' }, { status: 403 }) };
  }
  return { identity, denied: null };
}

/** The module prefixes this gate covers, exported for tests and for anything
 * (e.g. a future sitemap builder) that needs to recognise "is this a
 * member-only module path" without re-deriving the list. Kept in sync with
 * lib/rbac.ts#ROUTE_ROLE_GUARDS by convention — not auto-derived from it, to
 * avoid import cycles between the Edge-safe middleware and this Node module. */
export const MEMBER_ONLY_MODULE_PREFIXES = ['/gallery', '/experts', '/go-to-discom-partner'] as const;

/** FR-13.6/FR-7.9/FR-8.5/FR-8.8 regression guard, named from the FR-13 angle:
 * the ModuleKey values that must never surface to an anonymous searcher.
 * Structurally these three live in ExpertProfile/DiscomWorkListing/
 * TechnologyListing, not ContentItem, so app/api/search/route.ts can never
 * actually select one — this list is the second, defense-in-depth filter
 * applied directly in that route's SQL WHERE clause, and the single place
 * both the route and its regression test import it from. */
export const MEMBER_ONLY_CONTENT_MODULE_KEYS = ['EXPERTS', 'GO_TO_DISCOM_PARTNER', 'TECH_GALLERY'] as const;
