import type { MetadataRoute } from 'next';
import { prisma } from '@/lib/prisma';

export const revalidate = 3600; // regenerate at most hourly — Next.js sitemap convention, not 'force-dynamic'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://drr.example.in';

// FR-13.9: an XML sitemap listing ONLY published Public ContentItems —
// Restricted items (teaser or hidden) and every Experts/Go-To-Discom-Partner/
// Tech-Gallery row (FR-7.9/FR-8.5/FR-8.8/FR-13.6) must never appear. This
// queries ContentItem only, the same structural guarantee
// docs/implementation-status.md already records for app/api/search/route.ts
// and lib/newly-added.ts — there is nothing to additionally filter for those
// three modules because they live in different Prisma models entirely.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE_URL}/search`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${SITE_URL}/about`, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${SITE_URL}/contact`, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${SITE_URL}/terms`, changeFrequency: 'yearly', priority: 0.1 },
    { url: `${SITE_URL}/privacy`, changeFrequency: 'yearly', priority: 0.1 },
  ];

  let items: MetadataRoute.Sitemap = [];
  try {
    const published = await prisma.contentItem.findMany({
      where: { state: 'PUBLISHED', accessTier: 'PUBLIC' },
      select: { id: true, updatedAt: true },
    });
    items = published.map((item) => ({
      url: `${SITE_URL}/items/${item.id}`,
      lastModified: item.updatedAt,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }));
  } catch (err) {
    // No live Postgres in this sandbox (same caveat as every other DB-backed
    // route in this app) — fail to just the static pages rather than a 500.
    console.error('[sitemap] could not list published Public items', err instanceof Error ? err.message : err);
  }

  return [...staticPages, ...items];
}
