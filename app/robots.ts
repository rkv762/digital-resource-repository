import type { MetadataRoute } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://drr.example.in';

// FR-13.9: disallow every logged-in/admin area, plus the three member-only
// modules (FR-7.9/FR-8.5/FR-8.8/FR-13.6), from crawling entirely — on top of
// (not instead of) each of those areas' own noindex metadata and the
// sitemap's structural exclusion above.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin',
        '/admin/',
        '/reviewer',
        '/reviewer/',
        '/approver',
        '/approver/',
        '/submit',
        '/settings',
        '/gallery',
        '/gallery/',
        '/experts',
        '/experts/',
        '/go-to-discom-partner',
        '/go-to-discom-partner/',
        '/api/',
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
