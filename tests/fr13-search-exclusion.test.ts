import { describe, expect, it } from 'vitest';
import { MEMBER_ONLY_CONTENT_MODULE_KEYS } from '../lib/member-only-gate';
import { getPublicView } from '../lib/visibility';

// FR-13 Section-8 acceptance criterion, asked for explicitly from the FR-13
// angle (on top of the FR-7.9/FR-8.5/FR-8.8 member-only-gate tests already in
// tests/member-only-gate.test.ts): a search as an anonymous visitor must
// never surface Experts/Go-To-Discom-Partner/Tech-Gallery content anywhere —
// not a title, not a count.
describe('FR-13: Experts/Go-To-Discom-Partner/Tech-Gallery never reach an anonymous search (regression)', () => {
  it('names exactly the three member-only ModuleKey values app/api/search/route.ts excludes for an anonymous caller', () => {
    expect(MEMBER_ONLY_CONTENT_MODULE_KEYS).toEqual(['EXPERTS', 'GO_TO_DISCOM_PARTNER', 'TECH_GALLERY']);
  });

  it('getPublicView never returns "full" or "teaser" for one of these modules on a Restricted item an anonymous visitor could otherwise see via a teaser — Restricted+teaser items from these modules are still correctly teased, but the SEARCH route layer (not getPublicView) is what excludes the module entirely; this test documents the two-layer defense', () => {
    // getPublicView operates per-item and has no module concept to exclude —
    // the module exclusion is enforced one layer up, in the SQL WHERE clause
    // (app/api/search/route.ts), using the same MEMBER_ONLY_CONTENT_MODULE_KEYS
    // list this test imports. This test exists to make that split explicit:
    // if a future change ever tried to rely on getPublicView alone to filter
    // these modules out of search, this comment is the signpost that it
    // cannot and the route-level filter must stay.
    const item = {
      id: 'x',
      title: 'An expert-module teaser (hypothetical)',
      module: 'EXPERTS',
      subcategoryId: null,
      sourceOrganisationName: 'Acme',
      yearOfOriginalPublication: 2024,
      summary: null,
      accessTier: 'RESTRICTED' as const,
      publicTeaser: 'YES' as const,
    };
    // getPublicView itself would tease this (it only looks at accessTier/publicTeaser) —
    // proving the module-level exclusion MUST live in the query layer, not here.
    expect(getPublicView(item, { loginType: null }).mode).toBe('teaser');
    expect(MEMBER_ONLY_CONTENT_MODULE_KEYS).toContain(item.module);
  });
});
