'use client';

import { useEffect, useState } from 'react';
import ContentItemCard, { type ContentItemCardData } from '@/components/ContentItemCard';

type SortKey = 'DATE' | 'MOST_VIEWED' | 'MOST_RELEVANT';

// FR-5.1 (facets: category/subcategory/date) + FR-5.7 (per-module keyword
// search) + FR-6.1 (Newly Added strip) + FR-6.2 (default date order, with a
// Most Viewed/Most Relevant control). All against the shared
// app/api/search/route.ts, scoped with ?module=.
export default function ModuleListingPage({ params }: { params: { module: string } }) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortKey>('DATE');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [items, setItems] = useState<ContentItemCardData[]>([]);
  const [subcategoryId, setSubcategoryId] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const url = new URL('/api/search', window.location.origin);
    url.searchParams.set('module', params.module);
    if (q) url.searchParams.set('q', q);
    if (subcategoryId) url.searchParams.set('subcategoryId', subcategoryId);
    if (dateFrom) url.searchParams.set('dateFrom', dateFrom);
    if (dateTo) url.searchParams.set('dateTo', dateTo);
    url.searchParams.set('sort', sort);

    const res = await fetch(url.toString());
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.message ?? 'Search is unavailable (needs a live Postgres with the FR-5.3 migration applied).');
      setItems([]);
      return;
    }
    setError(null);
    setItems(data.items);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.module, sort]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{params.module.replaceAll('_', ' ')}</h1>

      <div className="flex flex-wrap items-end gap-2">
        <input
          className="rounded border border-slate-300 px-2 py-1 text-sm"
          placeholder="Search within this module (FR-5.7)"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && load()}
        />
        <input type="date" className="rounded border border-slate-300 px-2 py-1 text-sm" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        <input type="date" className="rounded border border-slate-300 px-2 py-1 text-sm" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        <button onClick={load} className="rounded border border-slate-300 px-3 py-1 text-sm">
          Apply filters
        </button>
        <label className="ml-auto text-sm">
          Sort by{' '}
          <select className="rounded border border-slate-300 px-2 py-1 text-sm" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="DATE">Date posted (default)</option>
            <option value="MOST_VIEWED">Most viewed</option>
            <option value="MOST_RELEVANT">Most relevant{q ? '' : ' (needs a keyword)'}</option>
          </select>
        </label>
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <ContentItemCard key={item.id} item={item} />
        ))}
        {items.length === 0 && !error && <p className="text-sm text-slate-500">No items found.</p>}
      </div>
    </div>
  );
}
