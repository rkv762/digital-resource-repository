'use client';

import { useEffect, useState } from 'react';
import ContentItemCard, { type ContentItemCardData } from '@/components/ContentItemCard';

// FR-6.1: distinct "Newly Added" area (separate from category listings),
// up to 2 items published repository-wide in the last 7 days, newest first.
// This page exists to exercise lib/newly-added.ts standalone in this phase —
// the real home page (a later phase, per the task brief) should mount the
// same component/query inline rather than linking here.
export default function NewlyAddedPage() {
  const [items, setItems] = useState<ContentItemCardData[]>([]);

  useEffect(() => {
    fetch('/api/newly-added')
      .then((r) => r.json())
      .then((data) => setItems(data.items));
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Newly Added</h1>
      <p className="text-sm text-slate-600">Up to 2 items published across the repository in the last 7 days.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <ContentItemCard key={item.id} item={item} />
        ))}
        {items.length === 0 && <p className="text-sm text-slate-500">Nothing published in the last 7 days.</p>}
      </div>
    </div>
  );
}
