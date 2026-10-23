'use client';

import { useState } from 'react';
import ContentItemCard, { type ContentItemCardData } from '@/components/ContentItemCard';

// FR-5.2: one central keyword search box across the entire repository.
// FR-5.1: facets by Category/Subcategory/date only. FR-5.4: synonym
// expansion happens server-side; expandedTerms is surfaced for transparency.
export default function SearchPage() {
  const [q, setQ] = useState('');
  const [module, setModule] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [items, setItems] = useState<ContentItemCardData[]>([]);
  const [facets, setFacets] = useState<Array<{ module: string; count: number }>>([]);
  const [expandedTerms, setExpandedTerms] = useState<string[]>([]);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openableOnly, setOpenableOnly] = useState(false);

  async function search() {
    const url = new URL('/api/search', window.location.origin);
    if (q) url.searchParams.set('q', q);
    if (module) url.searchParams.set('module', module);
    if (dateFrom) url.searchParams.set('dateFrom', dateFrom);
    if (dateTo) url.searchParams.set('dateTo', dateTo);
    // FR-13.5: a visitor's results are Public items + permitted teasers; this
    // filter drops the teasers (not directly openable/downloadable).
    if (openableOnly) url.searchParams.set('openableOnly', 'true');

    const res = await fetch(url.toString());
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.message ?? 'Search is unavailable (needs a live Postgres with the FR-5.3 migration applied).');
      setItems([]);
      return;
    }
    setError(null);
    setItems(data.items);
    setFacets(data.facets.modules);
    setExpandedTerms(data.expandedTerms ?? []);
    setTotalCount(data.totalCount);
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Search the repository</h1>
      <div className="flex gap-2">
        <input
          className="flex-1 rounded border border-slate-300 px-3 py-2 text-sm"
          placeholder="Search the entire repository (e.g. AT&C loss, smart meters...)"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && search()}
        />
        <button onClick={search} className="rounded bg-brand-700 px-4 py-2 text-sm text-white">
          Search
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <input type="date" className="rounded border border-slate-300 px-2 py-1" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        <input type="date" className="rounded border border-slate-300 px-2 py-1" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        <label className="flex items-center gap-1 text-xs text-slate-600">
          <input type="checkbox" checked={openableOnly} onChange={(e) => { setOpenableOnly(e.target.checked); search(); }} />
          Show only items I can open (FR-13.5)
        </label>
      </div>

      {expandedTerms.length > 1 && (
        <p className="text-xs text-slate-500">Also matched (FR-5.4 synonyms): {expandedTerms.join(' · ')}</p>
      )}

      {error && <p className="text-sm text-red-700">{error}</p>}
      {totalCount !== null && !error && <p className="text-sm text-slate-500">{totalCount} result(s)</p>}

      {facets.length > 0 && (
        <div className="flex flex-wrap gap-2 text-xs">
          <button onClick={() => { setModule(''); search(); }} className={`rounded-full border px-2 py-1 ${module === '' ? 'border-brand-700 bg-brand-50' : 'border-slate-300'}`}>
            All modules
          </button>
          {facets.map((f) => (
            <button
              key={f.module}
              onClick={() => { setModule(f.module); search(); }}
              className={`rounded-full border px-2 py-1 ${module === f.module ? 'border-brand-700 bg-brand-50' : 'border-slate-300'}`}
            >
              {f.module.replaceAll('_', ' ')} ({f.count})
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <ContentItemCard key={item.id} item={item} />
        ))}
      </div>
    </div>
  );
}
